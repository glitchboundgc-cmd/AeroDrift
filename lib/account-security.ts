import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "crypto";
import { prisma } from "./prisma";

const PIN_KEY_LENGTH = 64;
const PIN_LOCK_THRESHOLD = 5;
const PIN_LOCK_DURATION_MS = 15 * 60 * 1000;
const BILLING_ACCESS_TTL_SECONDS = 5 * 60;
const BILLING_ACCESS_COOKIE = "aerodrift_billing_access";
const BILLING_ADDRESS_AAD = Buffer.from("aerodrift:saved-billing-address:v1");
const CHECKOUT_DRAFT_AAD = Buffer.from("aerodrift:stripe-checkout-draft:v1");
const PIN_SCRYPT_OPTIONS = {
  N: 1 << 15,
  r: 8,
  p: 3,
  maxmem: 64 * 1024 * 1024,
};

type AccountPinRecord = {
  id: string;
  securityPinHash: string | null;
  securityPinFailedAttempts: number;
  securityPinLockedUntil: Date | null;
  securityPinVersion: number;
};

function getApplicationSecret() {
  const secret = process.env.BILLING_ENCRYPTION_KEY?.trim()
    || process.env.NEXTAUTH_SECRET?.trim()
    || process.env.AUTH_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error("Set NEXTAUTH_SECRET or a 32-character BILLING_ENCRYPTION_KEY to protect saved billing details.");
  }
  return secret;
}

function getPinPepper() {
  const pepper = process.env.BILLING_PIN_PEPPER?.trim()
    || process.env.NEXTAUTH_SECRET?.trim()
    || process.env.AUTH_SECRET?.trim();
  if (!pepper || pepper.length < 32) {
    throw new Error("Set NEXTAUTH_SECRET or a 32-character BILLING_PIN_PEPPER to protect the billing PIN.");
  }
  return pepper;
}

function deriveScrypt(value: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scryptCallback(value, salt, PIN_KEY_LENGTH, PIN_SCRYPT_OPTIONS, (error, key) => {
      if (error) reject(error);
      else resolve(key as Buffer);
    });
  });
}

export async function hashAccountPin(pin: string) {
  const salt = randomBytes(16);
  const derived = await deriveScrypt(`aerodrift-pin-v1:${pin}:${getPinPepper()}`, salt);
  return `scrypt-v1$${salt.toString("hex")}$${derived.toString("hex")}`;
}

export async function verifyAccountPinHash(pin: string, storedHash: string | null | undefined) {
  if (!storedHash) return false;
  const [scheme, saltHex, keyHex] = storedHash.split("$");
  if (scheme !== "scrypt-v1" || !/^[a-f0-9]{32}$/i.test(saltHex || "") || !/^[a-f0-9]{128}$/i.test(keyHex || "")) {
    return false;
  }

  const actual = await deriveScrypt(`aerodrift-pin-v1:${pin}:${getPinPepper()}`, Buffer.from(saltHex, "hex"));
  const expected = Buffer.from(keyHex, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function verifyAndTrackAccountPin(userId: string, pin: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      securityPinHash: true,
      securityPinFailedAttempts: true,
      securityPinLockedUntil: true,
      securityPinVersion: true,
    },
  });
  if (!user?.securityPinHash) return { ok: false as const, reason: "not-set" as const };

  const now = new Date();
  if (user.securityPinLockedUntil && user.securityPinLockedUntil > now) {
    return {
      ok: false as const,
      reason: "locked" as const,
      retryAfterSeconds: Math.ceil((user.securityPinLockedUntil.getTime() - now.getTime()) / 1000),
    };
  }

  const isValid = await verifyAccountPinHash(pin, user.securityPinHash);
  if (isValid) {
    await prisma.user.update({
      where: { id: user.id },
      data: { securityPinFailedAttempts: 0, securityPinLockedUntil: null },
    });
    return { ok: true as const, pinVersion: user.securityPinVersion };
  }

  const failedAttempts = user.securityPinFailedAttempts + 1;
  const isLocked = failedAttempts >= PIN_LOCK_THRESHOLD;
  const lockedUntil = isLocked ? new Date(now.getTime() + PIN_LOCK_DURATION_MS) : null;
  await prisma.user.update({
    where: { id: user.id },
    data: {
      securityPinFailedAttempts: isLocked ? 0 : failedAttempts,
      securityPinLockedUntil: lockedUntil,
    },
  });

  return isLocked
    ? { ok: false as const, reason: "locked" as const, retryAfterSeconds: PIN_LOCK_DURATION_MS / 1000 }
    : { ok: false as const, reason: "invalid" as const, attemptsRemaining: PIN_LOCK_THRESHOLD - failedAttempts };
}

function deriveDomainKey(domain: string) {
  return createHash("sha256")
    .update(`aerodrift:${domain}:v1\0${getApplicationSecret()}`)
    .digest();
}

export function encryptBillingAddress(plainText: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveDomainKey("billing-address"), iv);
  cipher.setAAD(BILLING_ADDRESS_AAD);
  const ciphertext = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), tag.toString("base64url"), ciphertext.toString("base64url")].join(".");
}

export function decryptBillingAddress(value: string) {
  const [version, ivValue, tagValue, ciphertextValue] = value.split(".");
  if (version !== "v1" || !ivValue || !tagValue || !ciphertextValue) {
    throw new Error("Saved billing address is not in a supported encrypted format.");
  }

  const decipher = createDecipheriv("aes-256-gcm", deriveDomainKey("billing-address"), Buffer.from(ivValue, "base64url"));
  decipher.setAAD(BILLING_ADDRESS_AAD);
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextValue, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function encryptCheckoutDraft(plainText: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveDomainKey("stripe-checkout-draft"), iv);
  cipher.setAAD(CHECKOUT_DRAFT_AAD);
  const ciphertext = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), tag.toString("base64url"), ciphertext.toString("base64url")].join(".");
}

export function decryptCheckoutDraft(value: string) {
  const [version, ivValue, tagValue, ciphertextValue] = value.split(".");
  if (version !== "v1" || !ivValue || !tagValue || !ciphertextValue) {
    throw new Error("Stored Stripe checkout details are not in a supported encrypted format.");
  }

  const decipher = createDecipheriv("aes-256-gcm", deriveDomainKey("stripe-checkout-draft"), Buffer.from(ivValue, "base64url"));
  decipher.setAAD(CHECKOUT_DRAFT_AAD);
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextValue, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function createBillingAccessToken(userId: string, pinVersion: number) {
  const payload = Buffer.from(JSON.stringify({
    sub: userId,
    version: pinVersion,
    expiresAt: Date.now() + BILLING_ACCESS_TTL_SECONDS * 1000,
  })).toString("base64url");
  const signature = createHmac("sha256", deriveDomainKey("billing-access"))
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
}

export function hasBillingAccess(token: string | undefined, userId: string, pinVersion: number) {
  if (!token) return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;

  const expected = createHmac("sha256", deriveDomainKey("billing-access")).update(payload).digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      sub?: unknown;
      version?: unknown;
      expiresAt?: unknown;
    };
    return data.sub === userId
      && data.version === pinVersion
      && typeof data.expiresAt === "number"
      && data.expiresAt > Date.now();
  } catch {
    return false;
  }
}

export const billingAccessCookieName = BILLING_ACCESS_COOKIE;
export const billingAccessTtlSeconds = BILLING_ACCESS_TTL_SECONDS;

export type BillingPinUser = AccountPinRecord;
