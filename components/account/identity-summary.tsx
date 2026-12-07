import { getInitials } from "../../lib/account-profile";

import type { AccountIdentity } from "../../lib/account-profile";

type IdentitySummaryProps = {
  identity: AccountIdentity;
};

export function IdentitySummary({ identity }: IdentitySummaryProps) {
  const initials = getInitials(identity.name, identity.email);

  return (
    <div className="mt-7 border-b border-[#c8d4ca] pb-5">
      <div className="flex items-center gap-3">
        {identity.image ? (
          <img
            src={identity.image}
            alt=""
            width={48}
            height={48}
            referrerPolicy="no-referrer"
            className="h-12 w-12 shrink-0 rounded-full object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#245943] text-sm font-bold text-white"
          >
            {initials}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-[#1d2928]">{identity.name || identity.email}</p>
          {identity.name && <p className="truncate text-sm text-[#718078]">{identity.email}</p>}
        </div>
      </div>
      <p className="mt-3 text-xs font-semibold text-[#245943]">
        {identity.provider === "google" ? "Signed in with Google" : "Signed in with email"}
      </p>
      <p className="mt-1 text-xs leading-5 text-[#718078]">Name and email aren&apos;t editable here.</p>
    </div>
  );
}
