import { createHash, randomBytes } from "crypto";

export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

export function hashPasswordResetToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function createPasswordResetToken() {
  const token = randomBytes(32).toString("hex");
  return { token, tokenHash: hashPasswordResetToken(token) };
}

export function getRequestOrigin(request: Request) {
  const requestOrigin = new URL(request.url).origin;

  // In production, build emailed links from the configured canonical origin.
  // Do not let an untrusted forwarded-host header change a password-reset URL.
  if (process.env.NODE_ENV === "production") {
    return process.env.NEXTAUTH_URL?.replace(/\/$/, "") || requestOrigin;
  }

  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedHost) {
    return `${forwardedProto === "http" ? "http" : "https"}://${forwardedHost}`;
  }

  // In development the app can be opened through localhost, a LAN address, or
  // a rotating tunnel. Prefer the request origin over a stale environment URL.
  return requestOrigin;
}
