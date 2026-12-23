import { Context, Next } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { admins, adminSessions } from "../db/schema";
import { safeEqual } from "../utils/validation";
import { cookieSameSite, getAllowedOrigins } from "../config";
import { logAudit } from "../utils/audit";

export interface AdminPayload {
  adminId: number;
  email: string;
  phone?: string;
  sid?: string;
  tv?: number;
}

export type AdminEnv = { Variables: { admin: AdminPayload } };

// --- Module-level guards and derived secrets ---
if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is required");

const jwtSecret = process.env.JWT_SECRET;

const deviceCookieSecret = crypto
  .createHmac("sha256", jwtSecret)
  .update("device-cookie")
  .digest("hex");

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

// --- Internal helpers ---

function verifyJWT(token: string): AdminPayload | null {
  try {
    return jwt.verify(token, jwtSecret) as AdminPayload;
  } catch {
    return null;
  }
}

function verifyTrustDeviceCookie(cookieValue: string, adminId: number): boolean {
  try {
    const [signature, storedAdminId, expiryTime, nonce] = cookieValue.split(".");
    if (!signature || !storedAdminId || !expiryTime || !nonce) return false;
    if (storedAdminId !== String(adminId)) return false;

    const expiry = parseInt(expiryTime, 10);
    if (isNaN(expiry) || Date.now() > expiry) return false;

    const payload = `${storedAdminId}.${expiryTime}.${nonce}`;
    const expectedSignature = crypto
      .createHmac("sha256", deviceCookieSecret)
      .update(payload)
      .digest("hex");

    return safeEqual(signature, expectedSignature);
  } catch {
    return false;
  }
}

// --- Exported functions ---

export function createTrustDeviceCookie(adminId: number): string {
  const expiryTime = Date.now() + SEVEN_DAYS_MS;
  const nonce = crypto.randomBytes(16).toString("hex");
  const payload = `${adminId}.${expiryTime}.${nonce}`;

  const signature = crypto
    .createHmac("sha256", deviceCookieSecret)
    .update(payload)
    .digest("hex");

  return `${signature}.${payload}`;
}

export async function createAdminSession(
  c: Context,
  adminId: number,
  isTrusted: boolean,
): Promise<string | undefined> {
  try {
    const id = crypto.randomBytes(24).toString("hex");
    const ipAddress =
      c.req.header("x-real-ip") ??
      c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ??
      null;
    const userAgent = c.req.header("user-agent") ?? null;
    const expiresAt = new Date(Date.now() + SEVEN_DAYS_MS);

    await db.insert(adminSessions).values({
      id,
      adminId,
      ipAddress: ipAddress ? ipAddress.slice(0, 64) : null,
      userAgent: userAgent ? userAgent.slice(0, 500) : null,
      isTrusted,
      expiresAt,
    });

    return id;
  } catch (err) {
    console.warn("[auth] failed to create admin session row:", err);
    return undefined;
  }
}

const LAST_SEEN_TOUCH_MS = 5 * 60 * 1000;

export async function requireAdmin(c: Context<AdminEnv>, next: Next) {
  const authHeader = c.req.header("Authorization");
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7)
    : getCookie(c, "admin_token");

  if (!token) {
    console.warn("requireAdmin: no token presented", { ip: c.req.header("x-real-ip") });
    return c.json({ error: "Unauthorized" }, 401);
  }

  // Enforce strict Origin validation on mutating admin requests (CSRF defence)
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const origin = c.req.header("Origin");
    if (origin && !getAllowedOrigins().includes(origin) && new URL(c.req.url).origin !== origin) {
      await logAudit(c, {
        action: "auth.unauthorized_access",
        category: "auth",
        severity: "warning",
        actorType: "system",
        entityType: "endpoint",
        entityId: `${c.req.method} ${c.req.path}`,
        summary: `Blocked admin request from forbidden origin: ${origin}`,
        metadata: { origin, method: c.req.method, path: c.req.path },
      });
      return c.json({ error: "Forbidden origin" }, 403);
    }
  }

  const payload = verifyJWT(token);
  if (!payload) {
    console.warn("requireAdmin: invalid or expired token", { ip: c.req.header("x-real-ip") });
    await logAudit(c, {
      action: "auth.unauthorized_access",
      category: "auth",
      severity: "warning",
      actorType: "system",
      entityType: "endpoint",
      entityId: `${c.req.method} ${c.req.path}`,
      summary: `Rejected invalid or expired session on ${c.req.method} ${c.req.path}`,
      metadata: { method: c.req.method, path: c.req.path },
    });
    return c.json({ error: "Invalid or expired session" }, 401);
  }

  // Verify tokenVersion against DB so password changes / revoke-others invalidate old JWTs
  const [adminRow] = await db
    .select({ tokenVersion: admins.tokenVersion })
    .from(admins)
    .where(eq(admins.id, payload.adminId));

  if (!adminRow || (adminRow.tokenVersion ?? 0) !== (payload.tv ?? 0)) {
    clearAdminTokenCookie(c);
    return c.json({ error: "Session expired. Please sign in again." }, 401);
  }

  // If token carries a session id, confirm it hasn't been revoked or expired
  if (payload.sid) {
    const [sessionRow] = await db
      .select({
        id: adminSessions.id,
        revokedAt: adminSessions.revokedAt,
        expiresAt: adminSessions.expiresAt,
        lastSeenAt: adminSessions.lastSeenAt,
      })
      .from(adminSessions)
      .where(eq(adminSessions.id, payload.sid));

    if (
      !sessionRow ||
      sessionRow.revokedAt !== null ||
      (sessionRow.expiresAt && sessionRow.expiresAt.getTime() < Date.now())
    ) {
      clearAdminTokenCookie(c);
      return c.json({ error: "Session has been revoked. Please sign in again." }, 401);
    }

    if (
      !sessionRow.lastSeenAt ||
      Date.now() - sessionRow.lastSeenAt.getTime() > LAST_SEEN_TOUCH_MS
    ) {
      void db
        .update(adminSessions)
        .set({ lastSeenAt: new Date() })
        .where(eq(adminSessions.id, payload.sid))
        .catch(() => {});
    }
  }

  c.set("admin", payload);
  await next();
}

export function isTrustedDevice(c: Context, adminId: number): boolean {
  const trustCookie = getCookie(c, "trust_device_token");
  if (!trustCookie) return false;
  return verifyTrustDeviceCookie(trustCookie, adminId);
}

export function setTrustDeviceCookie(c: Context, value: string): void {
  setCookie(c, "trust_device_token", value, {
    httpOnly: true,
    secure: true,
    sameSite: cookieSameSite(),
    maxAge: 7 * 24 * 60 * 60,
    path: "/",
  });
}

export function clearTrustDeviceCookie(c: Context): void {
  deleteCookie(c, "trust_device_token", {
    httpOnly: true,
    secure: true,
    sameSite: cookieSameSite(),
    path: "/",
  });
}

export function setAdminTokenCookie(c: Context, token: string): void {
  setCookie(c, "admin_token", token, {
    httpOnly: true,
    secure: true,
    sameSite: cookieSameSite(),
    maxAge: 60 * 60 * 24 * 7,
    path: "/",
  });
}

export function clearAdminTokenCookie(c: Context): void {
  deleteCookie(c, "admin_token", {
    httpOnly: true,
    secure: true,
    sameSite: cookieSameSite(),
    path: "/",
  });
}