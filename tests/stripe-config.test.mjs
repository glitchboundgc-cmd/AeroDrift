import assert from "node:assert/strict";
import { test } from "node:test";
import { getStripeConfigurationError } from "../lib/stripe.ts";

const variableNames = [
  "STRIPE_MODE",
  "STRIPE_LIVE_PAYMENTS_ENABLED",
  "STRIPE_IDENTITY_LIVE_ENABLED",
  "STRIPE_SECRET_KEY",
  "STRIPE_SECRET_KEY_TEST",
  "STRIPE_SECRET_KEY_LIVE",
  "STRIPE_WEBHOOK_SECRET",
  "STRIPE_WEBHOOK_SECRET_TEST",
  "STRIPE_WEBHOOK_SECRET_LIVE",
  "NODE_ENV",
];

function withStripeEnvironment(values, assertion) {
  const previous = new Map(variableNames.map((name) => [name, process.env[name]]));
  for (const name of variableNames) delete process.env[name];
  Object.assign(process.env, values);

  try {
    assertion();
  } finally {
    for (const name of variableNames) {
      const value = previous.get(name);
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

test("test mode accepts only a test key and does not require a webhook", () => {
  withStripeEnvironment({
    STRIPE_MODE: "test",
    STRIPE_SECRET_KEY_TEST: "sk_test_example",
    NODE_ENV: "development",
  }, () => {
    assert.equal(getStripeConfigurationError(), null);
  });
});

test("an unqualified legacy key cannot silently enable live mode", () => {
  withStripeEnvironment({
    STRIPE_SECRET_KEY: "sk_live_example",
    NODE_ENV: "production",
  }, () => {
    assert.equal(getStripeConfigurationError(), "STRIPE_SECRET_KEY_TEST is missing.");
  });
});

test("live mode rejects a test secret key", () => {
  withStripeEnvironment({
    STRIPE_MODE: "live",
    STRIPE_LIVE_PAYMENTS_ENABLED: "true",
    STRIPE_SECRET_KEY_LIVE: "sk_test_example",
    STRIPE_WEBHOOK_SECRET_LIVE: "whsec_example",
    NODE_ENV: "production",
  }, () => {
    assert.equal(
      getStripeConfigurationError(),
      "STRIPE_SECRET_KEY_LIVE must be a Stripe live-mode secret key.",
    );
  });
});

test("live mode requires explicit opt-in and production", () => {
  const liveEnvironment = {
    STRIPE_MODE: "live",
    STRIPE_SECRET_KEY_LIVE: "rk_live_example",
    STRIPE_WEBHOOK_SECRET_LIVE: "whsec_example",
    NODE_ENV: "production",
  };

  withStripeEnvironment(liveEnvironment, () => {
    assert.match(getStripeConfigurationError(), /STRIPE_LIVE_PAYMENTS_ENABLED=true/);
  });

  withStripeEnvironment({
    ...liveEnvironment,
    STRIPE_LIVE_PAYMENTS_ENABLED: "true",
    STRIPE_IDENTITY_LIVE_ENABLED: "true",
    NODE_ENV: "development",
  }, () => {
    assert.match(getStripeConfigurationError(), /production build/);
  });
});

test("live mode requires explicitly enabled Stripe Identity", () => {
  withStripeEnvironment({
    STRIPE_MODE: "live",
    STRIPE_LIVE_PAYMENTS_ENABLED: "true",
    STRIPE_SECRET_KEY_LIVE: "rk_live_example",
    STRIPE_WEBHOOK_SECRET_LIVE: "whsec_live_example",
    NODE_ENV: "production",
  }, () => {
    assert.match(getStripeConfigurationError(), /STRIPE_IDENTITY_LIVE_ENABLED=true/);
  });
});

test("live mode requires its own webhook secret", () => {
  withStripeEnvironment({
    STRIPE_MODE: "live",
    STRIPE_LIVE_PAYMENTS_ENABLED: "true",
    STRIPE_IDENTITY_LIVE_ENABLED: "true",
    STRIPE_SECRET_KEY_LIVE: "rk_live_example",
    STRIPE_WEBHOOK_SECRET: "whsec_legacy",
    NODE_ENV: "production",
  }, () => {
    assert.equal(
      getStripeConfigurationError(),
      "STRIPE_WEBHOOK_SECRET_LIVE is required for live payments.",
    );
  });
});

test("live mode accepts a production live key with its live webhook secret", () => {
  withStripeEnvironment({
    STRIPE_MODE: "live",
    STRIPE_LIVE_PAYMENTS_ENABLED: "true",
    STRIPE_IDENTITY_LIVE_ENABLED: "true",
    STRIPE_SECRET_KEY_LIVE: "rk_live_example",
    STRIPE_WEBHOOK_SECRET_LIVE: "whsec_live_example",
    NODE_ENV: "production",
  }, () => {
    assert.equal(getStripeConfigurationError(), null);
  });
});

test("invalid Stripe mode fails closed", () => {
  withStripeEnvironment({
    STRIPE_MODE: "production",
    STRIPE_SECRET_KEY_TEST: "sk_test_example",
    NODE_ENV: "production",
  }, () => {
    assert.equal(
      getStripeConfigurationError(),
      "STRIPE_MODE must be set to either test or live.",
    );
  });
});
