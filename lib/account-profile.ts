import type { TravelStyle } from "./profile-options";

export type AccountIdentity = {
  name: string | null;
  email: string;
  image: string | null;
  provider: "google" | "credentials";
  providerAccountId: string;
  emailVerified: boolean;
};

export type TravelerProfileValues = {
  phone: string;
  homeCountryCode: string;
  favoriteDestinations: string[];
  travelStyles: TravelStyle[];
  customMetadata?: Record<string, string | number | boolean>;
};

export type AccountSetupResponse =
  | { ok: true; profile: TravelerProfileValues }
  | {
      ok: false;
      error: string;
      fieldErrors?: Partial<Record<keyof TravelerProfileValues | "form", string>>;
    };

export type AccountProfileResponse =
  | { ok: true; profile: TravelerProfileValues | null }
  | {
      ok: false;
      error: string;
    };

export const EMPTY_TRAVELER_PROFILE: TravelerProfileValues = {
  phone: "",
  homeCountryCode: "",
  favoriteDestinations: [],
  travelStyles: [],
};

export function normalizeDestination(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

export function normalizePhone(value: string) {
  return value.replace(/[()\s-]/g, "");
}

export function getInitials(name: string | null | undefined, email: string) {
  const source = name?.trim() || email;
  return source
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
