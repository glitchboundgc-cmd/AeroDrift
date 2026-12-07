import assert from "node:assert/strict";
import { test } from "node:test";
import { getAuthErrorMessage } from "../lib/auth-errors.ts";

test("maps NextAuth OAuthSignin to its actionable Google OAuth message", () => {
  const message = getAuthErrorMessage("OAuthSignin");
  assert.match(message, /Google sign-in could not start/);
  assert.notEqual(message, getAuthErrorMessage("unknown"));
});
