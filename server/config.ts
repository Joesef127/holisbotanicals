/** Allowed browser origins for CORS and mutating-request Origin checks. */
export function getAllowedOrigins(): string[] {
  const configured = (process.env.CORS_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  const origins = new Set<string>([
    "https://www.holisbotanicals.com",
    "https://holisbotanicals.com",
    "https://prostanone.vercel.app",
    "https://prostanone-dev.vercel.app",
    ...configured,
    ...(process.env.VITE_FRONTEND_URL ? [process.env.VITE_FRONTEND_URL] : []),
  ]);

  if (process.env.NODE_ENV !== "production") {
    origins.add("http://localhost:3000");
  }
  return Array.from(origins);
}

/**
 * SameSite policy for auth cookies. Defaults to "None" in production so a
 * separate Render API (`VITE_API_URL`) works out-of-the-box with Vercel; set
 * SAME_ORIGIN_API=true if hosting `/api/*` on the same domain.
 */
export function cookieSameSite(): "Lax" | "None" {
  return process.env.NODE_ENV === "production" && process.env.SAME_ORIGIN_API !== "true"
    ? "None"
    : "Lax";
}
