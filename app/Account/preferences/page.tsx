import { MessageSquareText } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountShell } from "../../../components/account/account-shell";
import { AccountSetupForm } from "../../../components/account/account-setup-form";
import { SecurityBillingSettings } from "../../../components/account/security-billing-settings";
import { getAccountSession } from "../../../lib/account-session";
import { EMPTY_TRAVELER_PROFILE, getInitials, type AccountIdentity, type TravelerProfileValues } from "../../../lib/account-profile";
import { prisma } from "../../../lib/prisma";
import { TRAVEL_STYLE_IDS, type TravelStyle } from "../../../lib/profile-options";
import { AppearanceSetting } from "../../../components/account/appearance-setting";

async function loadPreferences(email: string) {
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

export default async function AccountPreferencesPage() {
  const session = await getAccountSession();
  if (!session) {
    redirect(`/Login?callbackUrl=${encodeURIComponent("/Account/preferences")}`);
  }

  let user: Awaited<ReturnType<typeof loadPreferences>> = null;
  let loadFailed = false;

  try {
    user = await loadPreferences(session.email);
  } catch {
    loadFailed = true;
  }

  const profile = user?.profile || null;
  const initials = getInitials(session.name, session.email);
  const identity: AccountIdentity = {
    name: session.name,
    email: session.email,
    image: session.image,
    provider: session.provider,
    providerAccountId: session.providerAccountId || `credentials:${session.email}`,
    emailVerified: session.emailVerified,
  };
  const initialValues: TravelerProfileValues = profile
    ? {
        phone: profile.phone,
        homeCountryCode: profile.homeCountryCode,
        favoriteDestinations: profile.favoriteDestinations.map((destination) => destination.name),
        travelStyles: profile.travelStyles
          .map((style) => style.style)
          .filter((style): style is TravelStyle => TRAVEL_STYLE_IDS.has(style)),
      }
    : EMPTY_TRAVELER_PROFILE;

  return (
    <AccountShell active="preferences" name={session.name} email={session.email} image={session.image}>
      <h1 className="font-display text-3xl font-bold tracking-[-0.05em] text-ink md:text-4xl">Preferences</h1>
      <p className="mt-2 max-w-lg text-sm leading-6 text-muted">
        Home country, phone, favorite destinations, and travel styles.
      </p>

      <AppearanceSetting />

      <Link
        href="/Account/messages"
        className="mt-5 flex items-center gap-3 rounded-xl border border-line bg-paper p-4 transition hover:border-line-strong hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-mint text-forest">
          <MessageSquareText aria-hidden="true" size={16} />
        </span>
        <span>
          <span className="block text-sm font-bold text-ink">Messages</span>
          <span className="mt-0.5 block text-xs text-muted">Check flight booking and checkout updates.</span>
        </span>
      </Link>

      {loadFailed ? (
        <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Preferences could not be loaded. Check the database connection and refresh.
        </p>
      ) : (
        <>
          <div className="mt-5 flex items-center gap-4 rounded-2xl bg-surface-muted p-4">
            {session.image ? (
              <img
                src={session.image}
                alt=""
                width={48}
                height={48}
                referrerPolicy="no-referrer"
                className="h-12 w-12 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-forest text-sm font-bold text-white">
                {initials}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ink">{session.name || session.email}</p>
              <p className="break-all text-xs leading-5 text-muted">{session.email}</p>
              <p className="mt-1 text-xs font-semibold text-forest">
                {session.provider === "google" ? "Signed in with Google" : "Signed in with email"}
              </p>
            </div>
          </div>

          <AccountSetupForm
            identity={identity}
            initialValues={initialValues}
            callbackUrl="/Account/preferences"
            layout="embedded"
          />
          <SecurityBillingSettings initialPinConfigured={Boolean(user?.securityPinHash)} />
        </>
      )}

      <p className="mt-6 text-xs leading-5 text-muted">
        Saved travelers are managed separately from these preferences.
      </p>
    </AccountShell>
  );
}
