import type { DuffelOrderPassenger } from "./duffel-order";

export type VerifiedPassport = {
  status: string;
  type: string | null;
  number?: string | null;
  first_name: string | null;
  last_name: string | null;
  issuing_country: string | null;
  dob?: { day: number | null; month: number | null; year: number | null } | null;
  expiration_date?: { day: number | null; month: number | null; year: number | null } | null;
};

function normalizedName(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function normalizedDocumentNumber(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function matchesDate(value: string | undefined, date: VerifiedPassport["dob"]) {
  if (!value || !date?.year || !date.month || !date.day) return false;
  const [year, month, day] = value.split("-").map(Number);
  return year === date.year && month === date.month && day === date.day;
}

function matchesExpiration(value: string | undefined, date: VerifiedPassport["expiration_date"]) {
  if (!value || !date?.year || !date.month) return false;
  const [year, month, day] = value.split("-").map(Number);
  return year === date.year
    && month === date.month
    && (date.day === null || day === date.day);
}

export function verifiedPassportMatchesPassenger(
  passenger: DuffelOrderPassenger,
  passport: VerifiedPassport,
) {
  const suppliedDocument = passenger.identity_document;
  if (
    passport.status !== "verified"
    || passport.type !== "passport"
    || !passport.number
    || !passport.first_name
    || !passport.last_name
    || !passport.issuing_country
    || !suppliedDocument?.number
    || !suppliedDocument.expires_on
    || !suppliedDocument.issuing_country_code
    || !passenger.born_on
  ) {
    return false;
  }

  return normalizedDocumentNumber(passport.number) === normalizedDocumentNumber(suppliedDocument.number)
    && normalizedName(passport.first_name) === normalizedName(passenger.given_name)
    && normalizedName(passport.last_name) === normalizedName(passenger.family_name)
    && passport.issuing_country.toUpperCase() === suppliedDocument.issuing_country_code.toUpperCase()
    && matchesDate(passenger.born_on, passport.dob)
    && matchesExpiration(suppliedDocument.expires_on, passport.expiration_date);
}
