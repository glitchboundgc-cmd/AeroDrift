"use client";

import { signIn } from "next-auth/react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { PlaneLoader } from "../ui/plane-loader";

type GoogleSignInButtonProps = {
  callbackUrl: string;
  desktopCode?: string;
  desktopProvider?: "google" | "credentials";
  label?: string;
  tone?: "light" | "dark";
  disabled?: boolean;
  className?: string;
};

export function GoogleSignInButton({
  callbackUrl,
  desktopCode,
  desktopProvider,
  label = "Continue with Google",
  tone = "light",
  disabled = false,
  className = "",
}: GoogleSignInButtonProps) {
  const [isRedirecting, setIsRedirecting] = useState(Boolean(desktopCode));
  const [error, setError] = useState("");
  const desktopSignInStarted = useRef(false);

  useEffect(() => {
    if (!desktopCode || !desktopProvider || desktopSignInStarted.current) return;
    desktopSignInStarted.current = true;

    void signIn("desktop", {
      code: desktopCode,
      provider: desktopProvider,
      callbackUrl,
      redirect: false,
    })
      .then((result) => {
        if (!result || result.error || !result.url) {
          setError("Desktop sign-in could not be completed. Return to AeroDrift and try again.");
          setIsRedirecting(false);
          return;
        }

        window.location.assign(result.url);
      })
      .catch(() => {
        setError("Desktop sign-in could not be completed. Return to AeroDrift and try again.");
        setIsRedirecting(false);
      });
  }, [callbackUrl, desktopCode, desktopProvider]);

  const handleSignIn = async () => {
    if (disabled || isRedirecting || desktopCode) return;

    setError("");
    setIsRedirecting(true);

    try {
      if (window.aerodriftDesktop) {
        await window.aerodriftDesktop.startGoogleSignIn(callbackUrl);
        return;
      }

      // NextAuth v4 starts OAuth through a POST carrying the CSRF token.
      // A plain link to /api/auth/signin/google only loops back with an error.
      await signIn(
        "google",
        { callbackUrl },
        { prompt: "select_account" },
      );
    } catch {
      setError("Google sign-in could not be opened. Check your connection and try again.");
      setIsRedirecting(false);
    }
  };

  const buttonClass = tone === "dark"
    ? "border border-gold bg-gold text-forest hover:bg-[#f7d6a7] focus-visible:ring-gold focus-visible:ring-offset-forest"
    : "border border-line-strong bg-surface text-ink hover:bg-surface-muted focus-visible:ring-forest focus-visible:ring-offset-paper";
  const errorClass = tone === "dark"
    ? "border-white/15 bg-white/10 text-white"
    : "border-danger/25 bg-[#fbeeea] text-danger";

  return (
    <div className={className}>
      <button
        type="button"
        onClick={handleSignIn}
        disabled={disabled || isRedirecting}
        className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${buttonClass}`}
      >
        {isRedirecting ? (
          <PlaneLoader size={22} decorative />
        ) : (
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-sm bg-white">
            <Image src="/google-g-logo.png" alt="" width={18} height={18} />
          </span>
        )}
        {isRedirecting
          ? desktopCode ? "Signing in to AeroDrift…" : window.aerodriftDesktop ? "Opening your browser…" : "Opening Google…"
          : label}
      </button>

      {error && (
        <p role="alert" className={`mt-3 rounded-xl border px-3 py-2 text-xs leading-5 ${errorClass}`}>
          {error}
        </p>
      )}
    </div>
  );
}
