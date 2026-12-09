/** Allowed browser origins for CORS and mutating-request Origin checks. */
export function getAllowedOrigins(): string[] {
  const configured = (process.env.CORS_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  const origins = new Set<string>([
    "https://www.holisbotanicals.com",
    "https://holisbotanicals.com",
    ...configured,
    ...(process.env.VITE_FRONTEND_URL ? [process.env.VITE_FRONTEND_URL] : []),
  ]);

  if (process.env.NODE_ENV !== "production") {
    origins.add("http://localhost:3000");
  }
  return Array.from(origins);
}

/**
 * SameSite policy for auth cookies. Same-origin hosting (Vercel `/api/*`)
 * uses Lax; set CROSS_ORIGIN_API=true only for a separately hosted API.
 */
export function cookieSameSite(): "Lax" | "None" {
  return process.env.CROSS_ORIGIN_API === "true" ? "None" : "Lax";
}
