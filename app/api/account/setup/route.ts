import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getAccountSession } from "../../../../lib/account-session";
import type { AccountProfileResponse, AccountSetupResponse, TravelerProfileValues } from "../../../../lib/account-profile";
import { normalizeDestination, normalizePhone } from "../../../../lib/account-profile";
import { prisma } from "../../../../lib/prisma";
import { COUNTRY_CODES, TRAVEL_STYLE_IDS, type TravelStyle } from "../../../../lib/profile-options";

type UnknownRecord = Record<string, unknown>;

type ValidatedValues = TravelerProfileValues & {
  customMetadata: Record<string, string | number | boolean>;
};

function isRecord(value: unknown): value is UnknownRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function validateCustomMetadata(value: unknown) {
  if (value === undefined) return {};
  if (!isRecord(value) || Object.keys(value).length > 20) return null;

  const result: Record<string, string | number | boolean> = {};
  for (const [key, item] of Object.entries(value)) {
    if (!/^[a-zA-Z0-9_]{1,50}$/.test(key)) return null;
    if (typeof item === "string") {
      if (item.length > 500) return null;
      result[key] = item;
    } else if (typeof item === "number" && Number.isFinite(item)) {
      result[key] = item;
    } else if (typeof item === "boolean") {
      result[key] = item;
    } else {
      return null;
    }
  }
  return result;
}

function validateValues(body: UnknownRecord): { values?: ValidatedValues; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  const phone = typeof body.phone === "string" ? normalizePhone(body.phone) : "";
  const homeCountryCode = typeof body.homeCountryCode === "string" ? body.homeCountryCode.trim().toUpperCase() : "";
  const rawDestinations = Array.isArray(body.favoriteDestinations) ? body.favoriteDestinations : [];
  const rawStyles = Array.isArray(body.travelStyles) ? body.travelStyles : [];
  const customMetadata = validateCustomMetadata(body.customMetadata);

  if (!COUNTRY_CODES.has(homeCountryCode)) fieldErrors.homeCountryCode = "Choose your home country.";
  if (!/^\+\d{10,15}$/.test(phone)) fieldErrors.phone = "Enter a valid phone number, including country code.";

  const destinations: string[] = [];
  for (const value of rawDestinations) {
    if (typeof value !== "string") {
      fieldErrors.favoriteDestinations = "Choose valid destinations.";
      break;
    }
    const destination = normalizeDestination(value);
    if (!destination || destination.length > 80) {
      fieldErrors.favoriteDestinations = "Each destination must be between 1 and 80 characters.";
      break;
    }
    if (!destinations.some((item) => item.toLowerCase() === destination.toLowerCase())) destinations.push(destination);
  }
  if (destinations.length > 8) fieldErrors.favoriteDestinations = "Choose no more than 8 destinations.";

  const travelStyles: TravelStyle[] = [];
  for (const value of rawStyles) {
    if (typeof value !== "string" || !TRAVEL_STYLE_IDS.has(value)) {
      fieldErrors.travelStyles = "Choose valid travel styles.";
      break;
    }
    if (!travelStyles.includes(value as TravelStyle)) travelStyles.push(value as TravelStyle);
  }
  if (travelStyles.length === 0) fieldErrors.travelStyles = "Choose at least one travel style.";
  if (customMetadata === null) fieldErrors.form = "Custom profile details could not be validated.";

  if (Object.keys(fieldErrors).length > 0 || customMetadata === null) return { fieldErrors };

  return {
    values: {
      phone,
      homeCountryCode,
      favoriteDestinations: destinations,
      travelStyles,
      customMetadata,
    },
    fieldErrors,
  };
}

export async function GET() {
  const session = await getAccountSession();

  if (!session) {
    return NextResponse.json<AccountProfileResponse>({ ok: false, error: "Session required. Sign in again to continue." }, { status: 401 });
  }

  const email = session.email;

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        profile: {
          include: {
            favoriteDestinations: { orderBy: { name: "asc" } },
            travelStyles: { orderBy: { style: "asc" } },
          },
        },
      },
    });

    return NextResponse.json<AccountProfileResponse>({
      ok: true,
      profile: user?.profile
        ? {
            phone: user.profile.phone,
            homeCountryCode: user.profile.homeCountryCode,
            favoriteDestinations: user?.profile.favoriteDestinations.map((destination) => destination.name) || [],
            travelStyles: user?.profile.travelStyles.map((style) => style.style as TravelerProfileValues["travelStyles"][number]) || [],
            customMetadata: user?.profile.customMetadataJson ? JSON.parse(user.profile.customMetadataJson) as Record<string, string | number | boolean> : undefined,
          }
        : null,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return NextResponse.json<AccountProfileResponse>(
        { ok: false, error: "The account database is unavailable. Check DATABASE_URL and run the Prisma migrations." },
        { status: 503 },
      );
    }

    return NextResponse.json<AccountProfileResponse>({ ok: false, error: "Profile details could not be read." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await getAccountSession();

  if (!session) {
    return NextResponse.json<AccountSetupResponse>({ ok: false, error: "Session required. Sign in again to continue." }, { status: 401 });
  }

  const email = session.email;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json<AccountSetupResponse>({ ok: false, error: "Profile details could not be read." }, { status: 400 });
  }

  if (!isRecord(body)) {
    return NextResponse.json<AccountSetupResponse>({ ok: false, error: "Profile details could not be read." }, { status: 400 });
  }

  const { values, fieldErrors } = validateValues(body);
  if (!values) {
    return NextResponse.json<AccountSetupResponse>({ ok: false, error: "Please check the highlighted fields.", fieldErrors }, { status: 400 });
  }

  try {
    const profile = await prisma.$transaction(async (transaction) => {
      const user = await transaction.user.upsert({
        where: { email },
        update: {
          name: session.name || undefined,
          image: session.image ?? undefined,
          provider: session.provider,
          ...(session.provider === "google" && session.providerAccountId
            ? { providerAccountId: session.providerAccountId }
            : {}),
          providerEmailVerified: session.emailVerified,
        },
        create: {
          email,
          name: session.name,
          image: session.image,
          provider: session.provider,
          providerAccountId: session.provider === "google" && session.providerAccountId
            ? session.providerAccountId
            : `credentials:${email}`,
          providerEmailVerified: session.emailVerified,
        },
      });

      const travelerProfile = await transaction.travelerProfile.upsert({
        where: { userId: user.id },
        update: {
          phone: values.phone,
          homeCountryCode: values.homeCountryCode,
          customMetadataJson: Object.keys(values.customMetadata).length > 0 ? JSON.stringify(values.customMetadata) : null,
        },
        create: {
          userId: user.id,
          phone: values.phone,
          homeCountryCode: values.homeCountryCode,
          customMetadataJson: Object.keys(values.customMetadata).length > 0 ? JSON.stringify(values.customMetadata) : null,
        },
      });

      await transaction.favoriteDestination.deleteMany({ where: { profileId: travelerProfile.id } });
      await transaction.travelStylePreference.deleteMany({ where: { profileId: travelerProfile.id } });

      if (values.favoriteDestinations.length > 0) {
        await transaction.favoriteDestination.createMany({
          data: values.favoriteDestinations.map((name) => ({
            profileId: travelerProfile.id,
            name,
            normalizedName: name.toLowerCase(),
          })),
        });
      }
      await transaction.travelStylePreference.createMany({
        data: values.travelStyles.map((style) => ({ profileId: travelerProfile.id, style })),
      });

      return travelerProfile;
    });

    return NextResponse.json<AccountSetupResponse>({
      ok: true,
      profile: {
        phone: profile.phone,
        homeCountryCode: profile.homeCountryCode,
        favoriteDestinations: values.favoriteDestinations,
        travelStyles: values.travelStyles,
        customMetadata: values.customMetadata,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") {
        return NextResponse.json<AccountSetupResponse>(
          { ok: false, error: "This email or Google account is already linked to another profile." },
          { status: 409 },
        );
      }

      return NextResponse.json<AccountSetupResponse>(
        { ok: false, error: "The account database is unavailable. Your entries are still here—check DATABASE_URL and try again." },
        { status: 503 },
      );
    }

    return NextResponse.json<AccountSetupResponse>({ ok: false, error: "We couldn’t save your profile. Your entries are still here—please try again." }, { status: 500 });
  }
}
