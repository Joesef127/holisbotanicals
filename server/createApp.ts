import { Hono } from "hono";
import { cors } from "hono/cors";
import auth from "./routes/auth";
import packagesRoute from "./routes/packages";
import prostanonePackagesRoute from "./routes/prostanonePackages";
import menosetPackagesRoute from "./routes/menosetPackages";
import testimonialsRoute from "./routes/testimonials";
import blog from "./routes/blog";
import payments from "./routes/payments";
import data from "./routes/data";
import seo from "./routes/seo";
import auditLogsRoute from "./routes/auditLogs";
import settingsRoute from "./routes/settings";
import { getAllowedOrigins } from "./config";

/** Single shared Hono app used by Vercel (api/index.ts), the Node server and dev server. */
export function createApp() {
  const app = new Hono().basePath("/api");

  app.onError((err, c) => {
    console.error("[unhandled]", err);
    return c.json({ error: "Internal server error" }, 500);
  });

  const allowedOrigins = getAllowedOrigins();

  app.use(
    "*",
    cors({
      origin: (origin) => (allowedOrigins.includes(origin) ? origin : null),
      credentials: true,
      allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization"],
    }),
  );

  app.route("/auth", auth);
  app.route("/packages/prostanone", prostanonePackagesRoute);
  app.route("/packages/menoset", menosetPackagesRoute);
  app.route("/prostanone/packages", prostanonePackagesRoute);
  app.route("/menoset/packages", menosetPackagesRoute);
  app.route("/packages", packagesRoute);
  app.route("/testimonials", testimonialsRoute);
  app.route("/blog", blog);
  app.route("/payments", payments);
  app.route("/audit-logs", auditLogsRoute);
  app.route("/settings", settingsRoute);
  app.route("/", data);
  app.route("/", seo);

  return app;
}
