"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import type { Session } from "next-auth";
import type { AccountIdentity, AccountProfileResponse, TravelerProfileValues } from "../../lib/account-profile";
import { AccountProfileSummary } from "../account/account-profile-summary";
import { AccountAccessPanel } from "../account/account-access-panel";
import { PlaneLoader } from "../ui/plane-loader";

type PersonalizedTripsViewProps = {
  onBrowseDestinations: () => void;
};

const personalizedCallbackUrl = "/?personalized=1";
const setupCallbackUrl = `/Account/setup?callbackUrl=${encodeURIComponent(personalizedCallbackUrl)}`;

function PersonalizedTripsLoading() {
  return (
    <div aria-busy="true" className="mt-8 border-t border-white/15 pt-6">
      <PlaneLoader size={56} decorative />
      <div className="h-3 w-32 animate-pulse rounded-full bg-white/15" />
      <div className="mt-4 h-8 w-72 max-w-full animate-pulse rounded-lg bg-white/15" />
      <div className="mt-3 h-4 w-full max-w-sm animate-pulse rounded-full bg-white/10" />
      <div className="mt-6 h-24 rounded-2xl bg-white/10" />
    </div>
  );
}

function getIdentity(user: Session["user"] | undefined): AccountIdentity | null {
  if (!user?.email) return null;

  return {
    name: user.name || null,
    email: user.email,
    image: user.image || null,
    provider: user.provider === "google" ? "google" : "credentials",
    providerAccountId: user.providerAccountId || "",
    emailVerified: user.emailVerified ?? false,
  };
}

export function PersonalizedTripsView({ onBrowseDestinations }: PersonalizedTripsViewProps) {
  const { data: session, status } = useSession();
  const accountEmail = session?.user?.email;
  const [profileState, setProfileState] = useState<
    | { email: string; status: "ready"; profile: TravelerProfileValues | null }
    | { email: string; status: "error" }
    | null
  >(null);

  useEffect(() => {
    if (status !== "authenticated" || !accountEmail) return;

    const controller = new AbortController();

    fetch("/api/account/setup", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const result = await response.json() as AccountProfileResponse;
        if (!response.ok || !result.ok) throw new Error(result.ok ? "Profile unavailable." : result.error);
        setProfileState({ email: accountEmail, status: "ready", profile: result.profile });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setProfileState({ email: accountEmail, status: "error" });
      });

    return () => controller.abort();
  }, [accountEmail, status]);

  const identity = getIdentity(session?.user);
  const currentProfileState = profileState?.email === accountEmail ? profileState : null;

  return (
    <div aria-labelledby="personalized-trips-title" className="mt-8 border-t border-white/15 pt-6">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#f2c78e]">Personalized trips</p>
      <h3 id="personalized-trips-title" className="mt-2 text-2xl font-bold tracking-[-0.04em] text-white">Make every trip feel like yours</h3>
      <p className="mt-2 max-w-sm text-sm leading-6 text-[#c9ded0]">
        {status === "authenticated"
          ? "Your saved places and travel styles shape the suggestions you see."
          : "Create an account or sign in to save your places and shape future suggestions."}
      </p>

      {status === "loading" && <PersonalizedTripsLoading />}

      {status === "unauthenticated" && (
        <AccountAccessPanel callbackUrl={personalizedCallbackUrl} signInCallbackUrl={setupCallbackUrl} />
      )}

      {status === "authenticated" && identity && currentProfileState === null && <PersonalizedTripsLoading />}

      {status === "authenticated" && identity && currentProfileState?.status === "error" && (
        <p role="alert" className="mt-5 rounded-xl border border-red-200/30 bg-red-950/20 px-3 py-2 text-xs leading-5 text-[#ffe4df]">
          We couldn’t load your profile. You can still edit it from account setup.
        </p>
      )}

      {status === "authenticated" && identity && currentProfileState?.status === "ready" && (
        <AccountProfileSummary identity={identity} profile={currentProfileState.profile} callbackUrl={personalizedCallbackUrl} />
      )}

      {status === "authenticated" && !identity && (
        <p role="alert" className="mt-5 rounded-xl border border-red-200/30 bg-red-950/20 px-3 py-2 text-xs leading-5 text-[#ffe4df]">
          Your sign-in session is missing account details. Please sign in with Google again.
        </p>
      )}

      <div className="mt-6 border-t border-white/15 pt-5">
        <p className="text-sm font-semibold text-white">No personalized trips yet</p>
        <p className="mt-1 max-w-sm text-sm leading-6 text-[#c9ded0]">Save places to shape future suggestions.</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          <button
            type="button"
            onClick={onBrowseDestinations}
            className="inline-flex items-center gap-2 text-sm font-bold text-[#c9ded0] underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f2c78e] focus-visible:ring-offset-2 focus-visible:ring-offset-[#245943]"
          >
            Browse destinations
            <ChevronRight aria-hidden="true" size={15} />
          </button>
          {status === "authenticated" && <Link href={setupCallbackUrl} className="inline-flex items-center gap-2 text-sm font-bold text-[#f2c78e] underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f2c78e] focus-visible:ring-offset-2 focus-visible:ring-offset-[#245943]">Edit account <ChevronRight aria-hidden="true" size={15} /></Link>}
        </div>
      </div>
    </div>
  );
}
