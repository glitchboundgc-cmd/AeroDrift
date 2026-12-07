import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "../../../auth";
import { EMPTY_TRAVELER_PROFILE, type AccountIdentity, type TravelerProfileValues } from "../../../lib/account-profile";
import { getSafeCallbackUrl } from "../../../lib/callback-url";
import { prisma } from "../../../lib/prisma";
import { TRAVEL_STYLE_IDS, type TravelStyle } from "../../../lib/profile-options";
import { AccountSetupForm } from "../../../components/account/account-setup-form";

type AccountSetupPageProps = {
  searchParams: Promise<{
    callbackUrl?: string | string[] | undefined;
  }>;
};

function isTravelStyle(value: string): value is TravelStyle {
  return TRAVEL_STYLE_IDS.has(value);
}

function parseCustomMetadata(value: string | null | undefined) {
  if (!value) return undefined;
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
    return parsed as Record<string, string | number | boolean>;
  } catch {
    return undefined;
  }
}

async function loadTraveler(email: string) {
  return prisma.user.findUnique({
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
}

export default async function AccountSetupPage({ searchParams }: AccountSetupPageProps) {
  const params = await searchParams;
  const callbackUrl = getSafeCallbackUrl(params.callbackUrl, "/?personalized=1");
  const session = await getServerSession(authOptions);
  const email = session?.user?.email?.trim().toLowerCase();
  const loginHref = `/Login?callbackUrl=${encodeURIComponent(`/Account/setup?callbackUrl=${encodeURIComponent(callbackUrl)}`)}`;

  if (!session || !email) {
    redirect(loginHref);
  }

  let user: Awaited<ReturnType<typeof loadTraveler>> = null;
  let profileStoreUnavailable = false;

  try {
    user = await loadTraveler(email);
  } catch {
    profileStoreUnavailable = true;
  }

  const identity: AccountIdentity = {
    name: session.user.name || user?.name || null,
    email,
    image: session.user.image || user?.image || null,
    provider: session.user.provider === "google" ? "google" : "credentials",
    providerAccountId: session.user.providerAccountId || `credentials:${email}`,
    emailVerified: session.user.emailVerified ?? user?.providerEmailVerified ?? false,
  };

  const initialValues: TravelerProfileValues = user?.profile
    ? {
        phone: user.profile.phone,
        homeCountryCode: user.profile.homeCountryCode,
        favoriteDestinations: user.profile.favoriteDestinations.map((destination) => destination.name),
        travelStyles: user.profile.travelStyles.map((style) => style.style).filter(isTravelStyle),
        customMetadata: parseCustomMetadata(user.profile.customMetadataJson),
      }
    : EMPTY_TRAVELER_PROFILE;

  return (
    <AccountSetupForm
      identity={identity}
      initialValues={initialValues}
      callbackUrl={callbackUrl}
      loadNotice={profileStoreUnavailable
        ? "Your saved profile could not be loaded from the database. You can still fill this in and save it again."
        : undefined}
    />
  );
}
