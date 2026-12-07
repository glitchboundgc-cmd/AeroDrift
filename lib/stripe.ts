import Stripe from "stripe";

export type StripeMode = "test" | "live";

const stripeClients = new Map<string, Stripe>();

export function getStripeMode(): StripeMode {
  const requested = (process.env.STRIPE_MODE || "").trim().toLowerCase();
  return requested === "live" ? "live" : "test";
}

export function getStripeSecretKey(mode = getStripeMode()) {
  const key = mode === "test"
    ? process.env.STRIPE_SECRET_KEY_TEST
    : process.env.STRIPE_SECRET_KEY_LIVE;
  return key?.trim() || "";
}

export function getStripeSecretKeyEnvName(mode = getStripeMode()) {
  return mode === "test" ? "STRIPE_SECRET_KEY_TEST" : "STRIPE_SECRET_KEY_LIVE";
}

export function getStripeWebhookSecret(mode = getStripeMode()) {
  const secret = mode === "test"
    ? process.env.STRIPE_WEBHOOK_SECRET_TEST || process.env.STRIPE_WEBHOOK_SECRET
    : process.env.STRIPE_WEBHOOK_SECRET_LIVE;
  return secret?.trim() || "";
}

export function getStripeWebhookSecretEnvName(mode = getStripeMode()) {
  return mode === "test" ? "STRIPE_WEBHOOK_SECRET_TEST" : "STRIPE_WEBHOOK_SECRET_LIVE";
}

export function getStripeConfigurationError(): string | null {
  const requestedMode = (process.env.STRIPE_MODE || "").trim().toLowerCase();
  if (requestedMode && requestedMode !== "test" && requestedMode !== "live") {
    return "STRIPE_MODE must be set to either test or live.";
  }

  const mode = getStripeMode();
  const secretKey = getStripeSecretKey(mode);
  const secretKeyEnvName = getStripeSecretKeyEnvName(mode);
  if (!secretKey) {
    return `${secretKeyEnvName} is missing.`;
  }

  const keyPattern = mode === "test" ? /^(sk|rk)_test_/ : /^(sk|rk)_live_/;
  if (!keyPattern.test(secretKey)) {
    return `${secretKeyEnvName} must be a Stripe ${mode}-mode secret key.`;
  }

  if (mode === "test") {
    const webhookSecret = getStripeWebhookSecret(mode);
    if (webhookSecret && !webhookSecret.startsWith("whsec_")) {
      return "The test Stripe webhook secret must start with whsec_.";
    }
    return null;
  }

  if (process.env.STRIPE_LIVE_PAYMENTS_ENABLED?.trim().toLowerCase() !== "true") {
    return "Live Stripe payments are disabled. Set STRIPE_LIVE_PAYMENTS_ENABLED=true only after completing the live-readiness checklist.";
  }

  if (process.env.STRIPE_IDENTITY_LIVE_ENABLED?.trim().toLowerCase() !== "true") {
    return "Live checkout is disabled until Stripe Identity is enabled and verified. Set STRIPE_IDENTITY_LIVE_ENABLED=true only after configuring Stripe Identity.";
  }

  if (process.env.NODE_ENV !== "production") {
    return "Live Stripe payments can only run in a production build.";
  }

  const webhookSecret = getStripeWebhookSecret(mode);
  if (!webhookSecret) {
    return `${getStripeWebhookSecretEnvName(mode)} is required for live payments.`;
  }
  if (!webhookSecret.startsWith("whsec_")) {
    return `${getStripeWebhookSecretEnvName(mode)} must be a Stripe webhook signing secret.`;
  }

  return null;
}

export function isStripeConfigured() {
  return getStripeConfigurationError() === null;
}

export function getStripe() {
  const configurationError = getStripeConfigurationError();
  if (configurationError) {
    throw new Error(`Stripe is not configured safely: ${configurationError}`);
  }

  const secretKey = getStripeSecretKey();
  let client = stripeClients.get(secretKey);
  if (!client) {
    client = new Stripe(secretKey);
    stripeClients.set(secretKey, client);
  }

  return client;
}

export function toStripeMinorUnits(amount: number, currency: string) {
  const code = currency.toLowerCase();
  const zeroDecimal = new Set([
    "bif", "clp", "djf", "gnf", "jpy", "kmf", "krw", "mga", "pyg", "rwf",
    "ugx", "vnd", "vuv", "xaf", "xof", "xpf",
  ]);
  const threeDecimal = new Set(["bhd", "jod", "kwd", "omr", "tnd"]);

  if (zeroDecimal.has(code)) return Math.round(amount);
  if (threeDecimal.has(code)) return Math.round(amount * 1000);
  return Math.round(amount * 100);
}
