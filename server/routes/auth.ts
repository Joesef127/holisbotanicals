import { Hono } from "hono";
// import { setCookie, deleteCookie } from "hono/cookie";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { db } from "../db";
import { admins, adminSessions } from "../db/schema";
import { and, desc, eq, gt, isNull, ne } from "drizzle-orm";
import {
  requireAdmin,
  type AdminEnv,
  createAdminSession,
  createTrustDeviceCookie,
  setTrustDeviceCookie,
  clearTrustDeviceCookie,
  isTrustedDevice,
  setAdminTokenCookie,
  clearAdminTokenCookie,
} from "../middleware/auth";
import {
  generateVerificationCode,
  getTokenExpiryTime,
  isTokenExpired,
} from "../utils/2fa";
import { sendVerificationEmail } from "../utils/email";
import { sendVerificationSMS } from "../utils/sms";
import { safeEqual } from "../utils/validation";
import { rateLimit } from "../middleware/rateLimit";
import { logAudit } from "../utils/audit";

const MAX_OTP_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;

const loginLimiter = rateLimit({ name: "auth-login", limit: 10, windowSeconds: 15 * 60 });
const verifyLimiter = rateLimit({ name: "auth-verify", limit: 20, windowSeconds: 15 * 60 });
const resendLimiter = rateLimit({ name: "auth-resend", limit: 5, windowSeconds: 15 * 60 });
const changePasswordLimiter = rateLimit({ name: "auth-change-pw", limit: 5, windowSeconds: 15 * 60 });

if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is required");
const jwtSecret = process.env.JWT_SECRET;

const E164_RE = /^\+[1-9]\d{7,14}$/;

const auth = new Hono<AdminEnv>();

// HMACs the verification code using the JWT secret to prevent token forgery if the database is compromised
function hmacCode(code: string): string {
  return crypto.createHmac("sha256", jwtSecret).update(code).digest("hex");
}

// POST /api/auth/login
// Step 1: Validate email + password, send verification code
// Returns: { pendingVerification: true, method: 'email' | 'sms' }
auth.post("/login", loginLimiter, async (c) => {
  try {
    const { email, password } = await c.req.json<{
      email: string;
      password: string;
    }>();

    if (!email || !password) {
      return c.json({ error: "Email and password are required" }, 400);
    }

    const [admin] = await db
      .select()
      .from(admins)
      .where(eq(admins.email, email.toLowerCase().trim()));

    if (!admin) {
      await logAudit(c, {
        action: "auth.login.failed",
        category: "auth",
        severity: "warning",
        actorType: "admin",
        actorId: email.toLowerCase().trim(),
        entityType: "admin",
        summary: `Failed login attempt for unknown admin email ${email.toLowerCase().trim()}`,
      });
      return c.json({ error: "Invalid credentials" }, 401);
    }

    const passwordValid = await bcrypt.compare(password, admin.passwordHash);
    if (!passwordValid) {
      await logAudit(c, {
        action: "auth.login.failed",
        category: "auth",
        severity: "warning",
        actorType: "admin",
        actorId: admin.email,
        entityType: "admin",
        entityId: String(admin.id),
        summary: `Failed login attempt (invalid password) for ${admin.email}`,
      });
      return c.json({ error: "Invalid credentials" }, 401);
    }

    // 2FA not set up — issue JWT directly
    if (!admin.twoFactorEnabled) {
      const sid = await createAdminSession(c, admin.id, false);
      const token = jwt.sign(
        {
          adminId: admin.id,
          email: admin.email,
          tv: admin.tokenVersion ?? 0,
          ...(sid ? { sid } : {}),
        },
        jwtSecret,
        { expiresIn: "7d" },
      );

      setAdminTokenCookie(c, token);
      await logAudit(c, {
        action: "auth.login.success",
        category: "auth",
        actorType: "admin",
        actorId: admin.email,
        entityType: "admin",
        entityId: String(admin.id),
        summary: `Admin signed in: ${admin.email}`,
        metadata: { twoFactorEnabled: false },
      });

      return c.json({
        success: true,
        email: admin.email,
        twoFactorEnabled: false,
      });
    }

    if (!admin.twoFactorMethod) {
      console.error(
        "[/api/auth/login] 2FA enabled but no delivery method configured",
        {
          adminId: admin.id,
        },
      );
      return c.json(
        { error: "Two-factor authentication is misconfigured" },
        500,
      );
    }

    // Trusted device — skip 2FA, issue JWT directly
    if (isTrustedDevice(c, admin.id)) {
      const sid = await createAdminSession(c, admin.id, true);
      const token = jwt.sign(
        {
          adminId: admin.id,
          email: admin.email,
          tv: admin.tokenVersion ?? 0,
          ...(sid ? { sid } : {}),
        },
        jwtSecret,
        { expiresIn: "7d" },
      );

      setAdminTokenCookie(c, token);
      await logAudit(c, {
        action: "auth.login.success",
        category: "auth",
        actorType: "admin",
        actorId: admin.email,
        entityType: "admin",
        entityId: String(admin.id),
        summary: `Admin signed in via trusted device: ${admin.email}`,
        metadata: { trustedDevice: true, twoFactorMethod: admin.twoFactorMethod },
      });

      return c.json({
        success: true,
        email: admin.email,
        twoFactorEnabled: true,
        twoFactorMethod: admin.twoFactorMethod,
        trustedDevice: true,
      });
    }

    // Generate and store verification code
    const verificationCode = generateVerificationCode();
    const expiresAt = getTokenExpiryTime();
    const loginChallenge = crypto.randomBytes(32).toString("hex");
    const challengeExpiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await db
      .update(admins)
      .set({
        verificationToken: hmacCode(verificationCode),
        verificationTokenExpiresAt: expiresAt,
        loginChallenge,
        loginChallengeExpiresAt: challengeExpiresAt,
        failedOtpAttempts: 0,
        lastOtpSentAt: new Date(),
      })
      .where(eq(admins.id, admin.id));

    // Send verification code via configured method
    let sendSuccess = false;
    if (admin.twoFactorMethod === "email") {
      sendSuccess = await sendVerificationEmail(
        admin.email,
        verificationCode,
        expiresAt,
      );
    } else if (admin.twoFactorMethod === "sms" && admin.phone) {
      sendSuccess = await sendVerificationSMS(
        admin.phone,
        verificationCode,
        expiresAt,
      );
    }

    if (!sendSuccess) {
      await logAudit(c, {
        action: "auth.login.failed",
        category: "auth",
        severity: "warning",
        actorType: "admin",
        actorId: admin.email,
        entityType: "admin",
        entityId: String(admin.id),
        summary: `Failed to send 2FA verification code via ${admin.twoFactorMethod} for ${admin.email}`,
        metadata: { method: admin.twoFactorMethod },
      });
      return c.json(
        {
          error: `Failed to send verification code via ${admin.twoFactorMethod}. Please try again.`,
        },
        500,
      );
    }

    await logAudit(c, {
      action: "auth.login.2fa_sent",
      category: "auth",
      actorType: "admin",
      actorId: admin.email,
      entityType: "admin",
      entityId: String(admin.id),
      summary: `Sent 2FA login verification code via ${admin.twoFactorMethod} to ${admin.email}`,
      metadata: { method: admin.twoFactorMethod },
    });

    return c.json({
      pendingVerification: true,
      method: admin.twoFactorMethod,
      email: admin.email.replace(
        /^(.)(.*)(@.*)$/,
        (_, a, b, c) => `${a}${"*".repeat(b.length)}${c}`,
      ),
      loginChallenge, // frontend holds this, sends it back with OTP
    });
  } catch (err) {
    console.error("[/api/auth/login]", err);
    return c.json({ error: "Internal server error" }, 500);
  }
});

// POST /api/auth/verify-token
// Step 2: Verify OTP code, issue JWT + optional trust device cookie
auth.post("/verify-token", verifyLimiter, async (c) => {
  try {
    const { email, verificationToken, trustThisDevice, loginChallenge } =
      await c.req.json<{
        email: string;
        verificationToken: string;
        trustThisDevice?: boolean;
        loginChallenge: string;
      }>();

    if (!email || !verificationToken || !loginChallenge) {
      return c.json(
        {
          error: "Email, verification token, and login challenge are required",
        },
        400,
      );
    }

    const [admin] = await db
      .select()
      .from(admins)
      .where(eq(admins.email, email.toLowerCase().trim()));

    if (!admin) {
      return c.json({ error: "Invalid credentials" }, 401);
    }

    if (!admin.twoFactorEnabled) {
      return c.json(
        { error: "Two-factor authentication is not enabled for this account" },
        400,
      );
    }

    // Validate challenge — proves password was checked in this session
    if (
      !admin.loginChallenge ||
      !admin.loginChallengeExpiresAt ||
      Date.now() > admin.loginChallengeExpiresAt.getTime() ||
      !safeEqual(admin.loginChallenge, loginChallenge)
    ) {
      return c.json(
        { error: "Invalid or expired login session. Please log in again." },
        401,
      );
    }

    if (admin.failedOtpAttempts >= MAX_OTP_ATTEMPTS) {
      return c.json(
        { error: "Too many failed attempts. Please log in again." },
        429,
      );
    }

    if (isTokenExpired(admin.verificationTokenExpiresAt)) {
      return c.json({ error: "Verification token has expired" }, 401);
    }

    const storedToken = admin.verificationToken;
    const incomingHash = hmacCode(String(verificationToken));

    if (!storedToken || !safeEqual(storedToken, incomingHash)) {
      const attempts = admin.failedOtpAttempts + 1;
      if (attempts >= MAX_OTP_ATTEMPTS) {
        // Lock out: invalidate the code and the login session, forcing a fresh login
        await db
          .update(admins)
          .set({
            failedOtpAttempts: attempts,
            verificationToken: null,
            verificationTokenExpiresAt: null,
            loginChallenge: null,
            loginChallengeExpiresAt: null,
          })
          .where(eq(admins.id, admin.id));
        await logAudit(c, {
          action: "auth.2fa.locked_out",
          category: "auth",
          severity: "critical",
          actorType: "admin",
          actorId: admin.email,
          entityType: "admin",
          entityId: String(admin.id),
          summary: `Admin 2FA locked out after ${attempts} failed attempts: ${admin.email}`,
          metadata: { attempts },
        });
        return c.json(
          { error: "Too many failed attempts. Please log in again." },
          429,
        );
      }
      await db
        .update(admins)
        .set({ failedOtpAttempts: attempts })
        .where(eq(admins.id, admin.id));
      await logAudit(c, {
        action: "auth.2fa.failed",
        category: "auth",
        severity: "warning",
        actorType: "admin",
        actorId: admin.email,
        entityType: "admin",
        entityId: String(admin.id),
        summary: `Invalid 2FA verification attempt (${attempts}/${MAX_OTP_ATTEMPTS}) for ${admin.email}`,
        metadata: { attempts },
      });
      return c.json({ error: "Invalid verification token" }, 401);
    }

    // Consume challenge and clear token
    await db
      .update(admins)
      .set({
        verificationToken: null,
        verificationTokenExpiresAt: null,
        loginChallenge: null, // ← consumed, can't be reused
        loginChallengeExpiresAt: null,
        failedOtpAttempts: 0,
        lastLoginAt: new Date(),
      })
      .where(eq(admins.id, admin.id));

    const sid = await createAdminSession(c, admin.id, Boolean(trustThisDevice));
    const token = jwt.sign(
      {
        adminId: admin.id,
        email: admin.email,
        tv: admin.tokenVersion ?? 0,
        ...(sid ? { sid } : {}),
      },
      jwtSecret,
      { expiresIn: "7d" },
    );

    setAdminTokenCookie(c, token);

    if (trustThisDevice) {
      const trustCookie = createTrustDeviceCookie(admin.id);
      setTrustDeviceCookie(c, trustCookie);
    }

    await logAudit(c, {
      action: "auth.2fa.verified",
      category: "auth",
      actorType: "admin",
      actorId: admin.email,
      entityType: "admin",
      entityId: String(admin.id),
      summary: `Admin verified 2FA and signed in: ${admin.email}`,
      metadata: {
        method: admin.twoFactorMethod,
        trustThisDevice: Boolean(trustThisDevice),
      },
    });

    return c.json({
      success: true,
      email: admin.email,
      twoFactorEnabled: admin.twoFactorEnabled,
      twoFactorMethod: admin.twoFactorMethod,
      trusted: trustThisDevice ?? false,
    });
  } catch (err) {
    console.error("[/api/auth/verify-token]", err);
    return c.json({ error: "Internal server error" }, 500);
  }
});

// POST /api/auth/resend-code
// Resends verification code without requiring password re-submission
// Body: { email }
auth.post("/resend-code", resendLimiter, async (c) => {
  try {
    const { email, loginChallenge } = await c.req.json<{
      email: string;
      loginChallenge: string;
    }>();

    if (!email || !loginChallenge) {
      return c.json({ error: "Email and login challenge are required" }, 400);
    }

    const [admin] = await db
      .select()
      .from(admins)
      .where(eq(admins.email, email.toLowerCase().trim()));

    // Fail silently if admin not found — prevents enumeration
    if (!admin || !admin.twoFactorEnabled || !admin.twoFactorMethod) {
      return c.json({ success: true });
    }

    // Validate challenge
    if (
      !admin.loginChallenge ||
      !admin.loginChallengeExpiresAt ||
      Date.now() > admin.loginChallengeExpiresAt.getTime() ||
      !safeEqual(admin.loginChallenge, loginChallenge)
    ) {
      return c.json({ error: "Invalid or expired login session. Please log in again." }, 401);
    }

    // Server-side cooldown to prevent SMS toll fraud
    if (admin.lastOtpSentAt) {
      const elapsed = Date.now() - admin.lastOtpSentAt.getTime();
      if (elapsed < RESEND_COOLDOWN_MS) {
        const retryAfter = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
        c.header("Retry-After", String(retryAfter));
        return c.json(
          { error: `Please wait ${retryAfter}s before requesting another code.` },
          429,
        );
      }
    }

    const verificationCode = generateVerificationCode();
    const expiresAt = getTokenExpiryTime();

    await db
      .update(admins)
      .set({
        verificationToken: hmacCode(verificationCode),
        verificationTokenExpiresAt: expiresAt,
        lastOtpSentAt: new Date(),
        // Challenge stays valid — resend doesn't consume it
      })
      .where(eq(admins.id, admin.id));

    if (admin.twoFactorMethod === "email") {
      await sendVerificationEmail(admin.email, verificationCode, expiresAt);
    } else if (admin.twoFactorMethod === "sms" && admin.phone) {
      await sendVerificationSMS(admin.phone, verificationCode, expiresAt);
    }

    await logAudit(c, {
      action: "auth.2fa.resend",
      category: "auth",
      actorType: "admin",
      actorId: admin.email,
      entityType: "admin",
      entityId: String(admin.id),
      summary: `Resent 2FA verification code via ${admin.twoFactorMethod} for ${admin.email}`,
      metadata: { method: admin.twoFactorMethod },
    });

    return c.json({ success: true });
  } catch (err) {
    console.error("[/api/auth/resend-code]", err);
    return c.json({ error: "Internal server error" }, 500);
  }
});

// POST /api/auth/setup-2fa
// Admin configures 2FA method (email or SMS) and phone number
// Requires authentication
auth.post("/setup-2fa", requireAdmin, async (c) => {
  try {
    const { method, phone } = await c.req.json<{
      method: "email" | "sms";
      phone?: string;
    }>();

    if (!method || !["email", "sms"].includes(method)) {
      return c.json(
        { error: "Invalid 2FA method. Must be 'email' or 'sms'" },
        400,
      );
    }

    if (method === "sms" && !phone) {
      return c.json({ error: "Phone number is required for SMS method" }, 400);
    }

    const admin = c.get("admin");

    let sanitizedPhone = phone;
    if (method === "sms") {
      const cleaned = phone!.replace(/\D/g, "");
      sanitizedPhone = `+${cleaned}`;

      // Validate against the same E.164 regex used in sms.ts
      if (!E164_RE.test(sanitizedPhone)) {
        return c.json(
          {
            error:
              "Invalid phone number. Must be in E.164 format (e.g. +2348012345678)",
          },
          400,
        );
      }
    }

    // Generate code and store it — 2FA is NOT enabled until confirmed
    const testCode = generateVerificationCode();
    const expiresAt = getTokenExpiryTime();

    await db
      .update(admins)
      .set({
        verificationToken: hmacCode(testCode),
        verificationTokenExpiresAt: expiresAt,
        pendingTwoFactorMethod: method,
        pendingPhone: method === "sms" ? sanitizedPhone : null,
      })
      .where(eq(admins.id, admin.adminId));

    let sendSuccess = false;
    if (method === "email") {
      sendSuccess = await sendVerificationEmail(
        admin.email,
        testCode,
        expiresAt,
      );
    } else if (method === "sms") {
      sendSuccess = await sendVerificationSMS(
        sanitizedPhone!,
        testCode,
        expiresAt,
      );
    }

    if (!sendSuccess) {
      return c.json(
        {
          error: `Failed to send verification code via ${method}. Please check your details and try again.`,
        },
        500,
      );
    }

    await logAudit(c, {
      action: "auth.2fa.setup_started",
      category: "auth",
      actorType: "admin",
      actorId: admin.email,
      entityType: "admin",
      entityId: String(admin.adminId),
      summary: `Started 2FA setup (${method}) for ${admin.email}`,
      metadata: { method },
    });

    return c.json({
      success: true,
      pendingConfirmation: true,
      message: `A code has been sent via ${method}. Call /confirm-2fa with the code to activate.`,
      method,
    });
  } catch (err) {
    console.error("[/api/auth/setup-2fa]", err);
    return c.json({ error: "Internal server error" }, 500);
  }
});

// POST /api/auth/confirm-2fa
// Confirms 2FA setup by verifying the test code — only now is 2FA activated
auth.post("/confirm-2fa", requireAdmin, async (c) => {
  try {
    const { code } = await c.req.json<{ code: string }>();
    if (!code) return c.json({ error: "Verification code is required" }, 400);

    const admin = c.get("admin");
    const [row] = await db
      .select()
      .from(admins)
      .where(eq(admins.id, admin.adminId));

    if (!row) return c.json({ error: "Admin not found" }, 404);

    if (isTokenExpired(row.verificationTokenExpiresAt)) {
      return c.json(
        { error: "Code has expired. Please restart 2FA setup." },
        400,
      );
    }

    const storedToken = row.verificationToken;
    const incomingHash = hmacCode(code);

    if (!storedToken || !safeEqual(storedToken, incomingHash)) {
      return c.json({ error: "Invalid verification code" }, 401);
    }

    // Code confirmed — now activate 2FA with the pending settings
    await db
      .update(admins)
      .set({
        twoFactorEnabled: true,
        twoFactorMethod: row.pendingTwoFactorMethod,
        phone: row.pendingPhone ?? row.phone,
        verificationToken: null,
        verificationTokenExpiresAt: null,
        pendingTwoFactorMethod: null,
        pendingPhone: null,
      })
      .where(eq(admins.id, admin.adminId));

    await logAudit(c, {
      action: "auth.2fa.activated",
      category: "auth",
      actorType: "admin",
      actorId: row.email,
      entityType: "admin",
      entityId: String(row.id),
      summary: `Activated 2FA (${row.pendingTwoFactorMethod}) for ${row.email}`,
      metadata: { method: row.pendingTwoFactorMethod },
    });

    return c.json({
      success: true,
      message: `Two-factor authentication has been activated via ${row.pendingTwoFactorMethod}.`,
    });
  } catch (err) {
    console.error("[/api/auth/confirm-2fa]", err);
    return c.json({ error: "Internal server error" }, 500);
  }
});

// GET /api/auth/me
auth.get("/me", requireAdmin, async (c) => {
  const admin = c.get("admin");
  const [row] = await db
    .select()
    .from(admins)
    .where(eq(admins.id, admin.adminId));

  if (!row) return c.json({ error: "Admin not found" }, 404);

  return c.json({
    email: row.email,
    twoFactorEnabled: row.twoFactorEnabled,
    twoFactorMethod: row.twoFactorMethod ?? null,
  });
});

// POST /api/auth/change-password — admin only
auth.post("/change-password", requireAdmin, changePasswordLimiter, async (c) => {
  try {
    const body = (await c.req.json().catch(() => null)) as {
      currentPassword?: unknown;
      newPassword?: unknown;
    } | null;

    const currentPassword = typeof body?.currentPassword === "string" ? body.currentPassword : "";
    const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";

    if (!currentPassword) {
      return c.json({ error: "Current password is required." }, 400);
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      return c.json({ error: "New password must be between 8 and 128 characters." }, 400);
    }
    if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      return c.json(
        { error: "New password must include an uppercase letter, a lowercase letter, and a number." },
        400,
      );
    }
    if (newPassword === currentPassword) {
      return c.json({ error: "New password must be different from your current password." }, 400);
    }

    const adminPayload = c.get("admin");
    const [row] = await db
      .select()
      .from(admins)
      .where(eq(admins.id, adminPayload.adminId));

    if (!row) return c.json({ error: "Admin not found" }, 404);

    const match = await bcrypt.compare(currentPassword, row.passwordHash);
    if (!match) {
      await logAudit(c, {
        action: "auth.password.change_failed",
        category: "auth",
        severity: "warning",
        actorType: "admin",
        actorId: row.email,
        entityType: "admin",
        entityId: String(row.id),
        summary: `Failed password change attempt (incorrect current password) for ${row.email}`,
      });
      return c.json({ error: "Current password is incorrect." }, 401);
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    const nextTv = (row.tokenVersion ?? 0) + 1;

    await db
      .update(admins)
      .set({ passwordHash: newHash, tokenVersion: nextTv })
      .where(eq(admins.id, row.id));

    // Revoke all other active sessions for this admin
    const currentSid = adminPayload.sid;
    await db
      .update(adminSessions)
      .set({ revokedAt: new Date() })
      .where(
        currentSid
          ? and(
              eq(adminSessions.adminId, row.id),
              ne(adminSessions.id, currentSid),
              isNull(adminSessions.revokedAt),
            )
          : and(eq(adminSessions.adminId, row.id), isNull(adminSessions.revokedAt)),
      );

    // Ensure the current session remains signed in with the new tokenVersion
    const activeSid = currentSid ?? (await createAdminSession(c, row.id, isTrustedDevice(c, row.id)));
    const newToken = jwt.sign(
      {
        adminId: row.id,
        email: row.email,
        tv: nextTv,
        ...(activeSid ? { sid: activeSid } : {}),
      },
      jwtSecret,
      { expiresIn: "7d" },
    );
    setAdminTokenCookie(c, newToken);

    await logAudit(c, {
      action: "auth.password.changed",
      category: "auth",
      severity: "warning",
      actorType: "admin",
      actorId: row.email,
      entityType: "admin",
      entityId: String(row.id),
      summary: `Admin changed password and revoked other sessions: ${row.email}`,
    });

    return c.json({
      success: true,
      message: "Password updated. All other sessions have been signed out.",
    });
  } catch (err) {
    console.error("[/api/auth/change-password]", err);
    return c.json({ error: "Internal server error" }, 500);
  }
});

// GET /api/auth/sessions — list active sessions for the current admin
auth.get("/sessions", requireAdmin, async (c) => {
  const adminPayload = c.get("admin");
  const rows = await db
    .select()
    .from(adminSessions)
    .where(
      and(
        eq(adminSessions.adminId, adminPayload.adminId),
        isNull(adminSessions.revokedAt),
        gt(adminSessions.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(adminSessions.lastSeenAt));

  return c.json({
    currentDeviceTrusted: isTrustedDevice(c, adminPayload.adminId),
    sessions: rows.map((s) => ({
      id: s.id,
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      isTrusted: s.isTrusted,
      createdAt: s.createdAt,
      lastSeenAt: s.lastSeenAt,
      expiresAt: s.expiresAt,
      isCurrent: Boolean(adminPayload.sid && s.id === adminPayload.sid),
    })),
  });
});

// POST /api/auth/sessions/revoke-others — invalidate all other sessions & bump tokenVersion
auth.post("/sessions/revoke-others", requireAdmin, async (c) => {
  const adminPayload = c.get("admin");
  const [row] = await db
    .select({ id: admins.id, email: admins.email, tokenVersion: admins.tokenVersion })
    .from(admins)
    .where(eq(admins.id, adminPayload.adminId));

  if (!row) return c.json({ error: "Admin not found" }, 404);

  const nextTv = (row.tokenVersion ?? 0) + 1;
  await db
    .update(admins)
    .set({ tokenVersion: nextTv })
    .where(eq(admins.id, row.id));

  const currentSid = adminPayload.sid;
  await db
    .update(adminSessions)
    .set({ revokedAt: new Date() })
    .where(
      currentSid
        ? and(
            eq(adminSessions.adminId, row.id),
            ne(adminSessions.id, currentSid),
            isNull(adminSessions.revokedAt),
          )
        : and(eq(adminSessions.adminId, row.id), isNull(adminSessions.revokedAt)),
    );

  const activeSid = currentSid ?? (await createAdminSession(c, row.id, isTrustedDevice(c, row.id)));
  const newToken = jwt.sign(
    {
      adminId: row.id,
      email: row.email,
      tv: nextTv,
      ...(activeSid ? { sid: activeSid } : {}),
    },
    jwtSecret,
    { expiresIn: "7d" },
  );
  setAdminTokenCookie(c, newToken);

  await logAudit(c, {
    action: "auth.sessions.revoked_all_others",
    category: "auth",
    severity: "warning",
    actorType: "admin",
    actorId: row.email,
    entityType: "admin",
    entityId: String(row.id),
    summary: `Revoked all other active sessions for ${row.email}`,
  });

  return c.json({ success: true });
});

// DELETE /api/auth/sessions/:id — revoke a single session
auth.delete("/sessions/:id", requireAdmin, async (c) => {
  const adminPayload = c.get("admin");
  const sid = c.req.param("id");
  if (!sid) return c.json({ error: "Session ID is required" }, 400);

  const [revoked] = await db
    .update(adminSessions)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(adminSessions.id, sid),
        eq(adminSessions.adminId, adminPayload.adminId),
        isNull(adminSessions.revokedAt),
      ),
    )
    .returning();

  if (!revoked) {
    return c.json({ error: "Session not found" }, 404);
  }

  const isCurrent = Boolean(adminPayload.sid && sid === adminPayload.sid);
  if (isCurrent) {
    clearAdminTokenCookie(c);
  }

  await logAudit(c, {
    action: "auth.session.revoked",
    category: "auth",
    severity: "warning",
    actorType: "admin",
    actorId: adminPayload.email,
    entityType: "session",
    entityId: sid,
    summary: isCurrent
      ? `Admin revoked their current session: ${adminPayload.email}`
      : `Admin revoked an active session for ${adminPayload.email}`,
  });

  return c.json({ success: true, revokedCurrent: isCurrent });
});

// POST /api/auth/revoke-trusted-device — clear 2FA trust cookie on current browser
auth.post("/revoke-trusted-device", requireAdmin, async (c) => {
  const adminPayload = c.get("admin");
  clearTrustDeviceCookie(c);

  if (adminPayload.sid) {
    await db
      .update(adminSessions)
      .set({ isTrusted: false })
      .where(
        and(
          eq(adminSessions.id, adminPayload.sid),
          eq(adminSessions.adminId, adminPayload.adminId),
        ),
      )
      .catch(() => {});
  }

  await logAudit(c, {
    action: "auth.trusted_device.revoked",
    category: "auth",
    actorType: "admin",
    actorId: adminPayload.email,
    entityType: "admin",
    entityId: String(adminPayload.adminId),
    summary: `Removed 2FA trusted-device status for current browser (${adminPayload.email})`,
  });

  return c.json({ success: true });
});

// POST /api/auth/logout
auth.post("/logout", async (c) => {
  let actorEmail: string | null = null;
  let sid: string | undefined;
  try {
    const authHeader = c.req.header("Authorization");
    const cookieMatch = c.req.header("Cookie")?.match(/(?:^|;\s*)admin_token=([^;]+)/);
    const token = authHeader?.startsWith("Bearer ")
      ? authHeader.slice(7)
      : cookieMatch?.[1];
    if (token) {
      const decoded = jwt.verify(token, jwtSecret) as { email?: string; sid?: string };
      actorEmail = decoded?.email ?? null;
      sid = decoded?.sid;
    }
  } catch {
    /* ignore expired/invalid token on logout */
  }
  if (sid) {
    await db
      .update(adminSessions)
      .set({ revokedAt: new Date() })
      .where(eq(adminSessions.id, sid))
      .catch(() => {});
  }
  clearAdminTokenCookie(c);
  await logAudit(c, {
    action: "auth.logout",
    category: "auth",
    actorType: "admin",
    actorId: actorEmail,
    summary: actorEmail ? `Admin signed out: ${actorEmail}` : "Admin signed out",
  });
  // trust_device_token intentionally NOT cleared — persists for 7 days across sessions
  return c.json({ success: true });
});

export default auth;
