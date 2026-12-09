import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import {
  createDesktopLoginCode,
  getSafeDesktopCallbackUrl,
  hashDesktopLoginCode,
  isDesktopAuthState,
} from "../lib/desktop-auth.ts";
import { getSafeCallbackPath, parseDesktopAuthLink } from "../desktop/deep-link.mjs";

test("desktop login codes are high-entropy, URL-safe, and stored as hashes", () => {
  const code = createDesktopLoginCode();
  assert.match(code, /^[\w-]{43}$/);
  assert.equal(hashDesktopLoginCode(code), hashDesktopLoginCode(code));
  assert.notEqual(hashDesktopLoginCode(code), code);
});

test("desktop callback paths stay on the app origin", () => {
  assert.equal(getSafeDesktopCallbackUrl("/Account/messages?outcome=success"), "/Account/messages?outcome=success");
  assert.equal(getSafeCallbackPath("/Account/bookings"), "/Account/bookings");
  assert.equal(getSafeDesktopCallbackUrl("//example.com"), "/Account");
  assert.equal(getSafeDesktopCallbackUrl("/\\example.com"), "/Account");
  assert.equal(getSafeCallbackPath("https://example.com"), "/Account");
});

test("desktop auth deep links require a valid one-time state and provider", () => {
  const state = randomUUID();
  const code = createDesktopLoginCode();
  const deepLink = new URL("aerodrift://auth");
  deepLink.searchParams.set("state", state);
  deepLink.searchParams.set("code", code);
  deepLink.searchParams.set("provider", "google");

  assert.equal(isDesktopAuthState(state), true);
  assert.deepEqual(parseDesktopAuthLink(deepLink.href), { state, code, provider: "google" });
  deepLink.searchParams.set("provider", "credentials");
  assert.equal(parseDesktopAuthLink(deepLink.href)?.provider, "credentials");
  deepLink.searchParams.set("state", "invalid");
  assert.equal(parseDesktopAuthLink(deepLink.href), null);
});
