"use client";

import { LogOut } from "lucide-react";
import { signOut } from "next-auth/react";
import { useState } from "react";
import { PlaneLoader } from "../ui/plane-loader";

type AccountSignOutButtonProps = {
  tone?: "light" | "dark";
  label?: string;
};

export function AccountSignOutButton({ tone = "light", label = "Sign out" }: AccountSignOutButtonProps) {
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleSignOut = () => {
    setIsSigningOut(true);
    void signOut({ callbackUrl: "/" }).catch(() => setIsSigningOut(false));
  };

  const toneClass = tone === "dark"
    ? "text-white/70 hover:text-white focus-visible:ring-gold focus-visible:ring-offset-forest"
    : "text-muted hover:text-ink focus-visible:ring-forest focus-visible:ring-offset-canvas";

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={isSigningOut}
      className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold transition hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60 ${toneClass}`}
    >
      {isSigningOut ? (
        <PlaneLoader size={20} decorative />
      ) : (
        <LogOut aria-hidden="true" size={13} />
      )}
      {isSigningOut ? "Signing out…" : label}
    </button>
  );
}
