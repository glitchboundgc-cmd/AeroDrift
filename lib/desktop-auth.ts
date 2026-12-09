import { createHash, randomBytes } from "node:crypto";

export function createDesktopLoginCode() {
  return randomBytes(32).toString("base64url");
}

export function hashDesktopLoginCode(code: string) {
  return createHash("sha256").update(code).digest("hex");
}

export function isDesktopAuthState(value: string) {
  return /^[a-f\d]{8}-[a-f\d]{4}-[1-8][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(value);
}

export function getSafeDesktopCallbackUrl(value: string | null, fallback = "/Account") {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\u0000-\u001f]/.test(value)) {
    return fallback;
  }

  const baseUrl = new URL("https://aerodrift.invalid");
  const callbackUrl = new URL(value, baseUrl);
  if (callbackUrl.origin !== baseUrl.origin) return fallback;

  return `${callbackUrl.pathname}${callbackUrl.search}${callbackUrl.hash}`;
}
