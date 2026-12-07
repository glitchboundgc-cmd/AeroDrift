import Link from "next/link";
import { Check, Pencil, UserRound } from "lucide-react";
import type { AccountIdentity, TravelerProfileValues } from "../../lib/account-profile";
import { getInitials } from "../../lib/account-profile";
import { getCountryName, getTravelStyleLabel } from "../../lib/profile-options";
import { AccountSignOutButton } from "./account-sign-out-button";

type AccountProfileSummaryProps = {
  identity: AccountIdentity;
  profile: TravelerProfileValues | null;
  callbackUrl: string;
};

export function AccountProfileSummary({ identity, profile, callbackUrl }: AccountProfileSummaryProps) {
  const initials = getInitials(identity.name, identity.email);
  const setupHref = `/Account/setup?callbackUrl=${encodeURIComponent(callbackUrl)}`;

  return (
    <div className="mt-6 rounded-2xl border border-white/15 bg-white/10 p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {identity.image ? (
            <img
              src={identity.image}
              alt=""
              width={44}
              height={44}
              referrerPolicy="no-referrer"
              className="h-11 w-11 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f2c78e] text-sm font-bold text-[#245943]">
              {initials}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white">{identity.name || identity.email}</p>
            <p className="truncate text-xs text-[#c9ded0]">{identity.email}</p>
          </div>
        </div>
        <UserRound aria-hidden="true" size={18} className="shrink-0 text-[#f2c78e]" />
      </div>

      {profile ? (
        <div className="mt-4 space-y-3 border-t border-white/15 pt-4 text-xs text-[#c9ded0]">
          <div className="flex items-start justify-between gap-4">
            <span>Home country</span>
            <strong className="text-right text-white">{getCountryName(profile.homeCountryCode)}</strong>
          </div>
          <div>
            <span>Favorite places</span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {profile.favoriteDestinations.length > 0 ? profile.favoriteDestinations.map((destination) => (
                <span key={destination} className="rounded-full bg-white/10 px-2.5 py-1 text-white">{destination}</span>
              )) : <span className="text-[#a8c4ad]">No places saved yet</span>}
            </div>
          </div>
          <div>
            <span>Travel style</span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {profile.travelStyles.map((style) => (
                <span key={style} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-white">
                  <Check aria-hidden="true" size={12} />
                  {getTravelStyleLabel(style)}
                </span>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-4 border-t border-white/15 pt-4 text-xs leading-5 text-[#c9ded0]">
          Your Google account is ready. Add a few travel preferences to make recommendations feel more like you.
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Link
          href={setupHref}
          className="inline-flex items-center gap-2 text-xs font-bold text-[#f2c78e] underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f2c78e] focus-visible:ring-offset-2 focus-visible:ring-offset-[#245943]"
        >
          <Pencil aria-hidden="true" size={13} />
          {profile ? "Edit profile" : "Finish profile"}
        </Link>
        <AccountSignOutButton tone="dark" />
      </div>
    </div>
  );
}
