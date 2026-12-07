type OrderPassenger = {
  title?: unknown;
  given_name?: unknown;
  family_name?: unknown;
  gender?: unknown;
  born_on?: unknown;
  email?: unknown;
  phone_number?: unknown;
  identity_document?: {
    number?: unknown;
    expires_on?: unknown;
    issuing_country_code?: unknown;
  } | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isIsoDate(value: unknown, mustBeFuture: boolean) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;

  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return mustBeFuture ? date.getTime() >= todayUtc : date.getTime() <= todayUtc;
}

function isValidIdentityDocument(value: unknown) {
  if (!isRecord(value)) return false;
  return value.type === "passport"
    && typeof value.number === "string"
    && /^[A-Z0-9]{5,20}$/i.test(value.number)
    && isIsoDate(value.expires_on, true)
    && typeof value.issuing_country_code === "string"
    && /^[A-Z]{2}$/i.test(value.issuing_country_code);
}

function isValidPassenger(value: unknown): value is OrderPassenger {
  if (!isRecord(value)) return false;
  const namePattern = /^[A-Za-z][A-Za-z '\u002d]*$/;
  return (value.title === "mr" || value.title === "ms")
    && typeof value.given_name === "string"
    && namePattern.test(value.given_name.trim())
    && typeof value.family_name === "string"
    && namePattern.test(value.family_name.trim())
    && (value.gender === "m" || value.gender === "f")
    && isIsoDate(value.born_on, false)
    && typeof value.email === "string"
    && value.email.length <= 254
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email)
    && typeof value.phone_number === "string"
    && /^\+\d{10,15}$/.test(value.phone_number)
    && isValidIdentityDocument(value.identity_document);
}

function isValidBillingAddress(value: unknown) {
  if (!isRecord(value)) return false;
  return typeof value.line1 === "string"
    && Boolean(value.line1.trim())
    && typeof value.city === "string"
    && Boolean(value.city.trim())
    && typeof value.postalCode === "string"
    && Boolean(value.postalCode.trim())
    && typeof value.country === "string"
    && /^[A-Z]{2}$/i.test(value.country);
}

export function validateDuffelOrderDraft(value: unknown): string | null {
  if (!isRecord(value)) return "Booking details could not be read.";
  if (typeof value.offerId !== "string" || !/^off_[A-Za-z0-9]+$/.test(value.offerId)) {
    return "A valid flight offer is required.";
  }
  if (!Array.isArray(value.passengers) || value.passengers.length < 1 || value.passengers.length > 12) {
    return "Between one and twelve passenger details are required.";
  }
  if (typeof value.amount !== "number" || !Number.isFinite(value.amount) || value.amount <= 0) {
    return "A valid amount is required.";
  }
  if (value.currency !== undefined && (typeof value.currency !== "string" || !/^[A-Z]{3}$/i.test(value.currency))) {
    return "A valid payment currency is required.";
  }
  if (!value.passengers.every(isValidPassenger)) {
    return "Passenger identity, contact, or passport details are incomplete or invalid.";
  }
  if (!isValidBillingAddress(value.billingAddress)) {
    return "Complete the billing address, city, postal code, and country before payment.";
  }

  const services = value.services === undefined ? [] : value.services;
  if (!Array.isArray(services) || services.some((service) => (
    !isRecord(service)
    || typeof service.id !== "string"
    || !/^ase_[A-Za-z0-9]+$/.test(service.id)
    || (service.quantity !== undefined && (!Number.isInteger(service.quantity) || Number(service.quantity) < 1 || Number(service.quantity) > 12))
  ))) {
    return "Selected seat or bag services are invalid.";
  }

  return null;
}
