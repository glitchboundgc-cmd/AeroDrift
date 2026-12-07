import Link from "next/link";
import { GoogleSignInButton } from "../auth/google-sign-in-button";

type AccountAccessPanelProps = {
  /** Final destination after sign-in and profile setup. */
  callbackUrl: string;
  /** Destination handed to Google after the OAuth callback. */
  signInCallbackUrl: string;
  theme?: "dark" | "light";
  oauthUnavailable?: boolean;
};

export function AccountAccessPanel({
  callbackUrl,
  signInCallbackUrl,
  theme = "dark",
  oauthUnavailable = false,
}: AccountAccessPanelProps) {
  const isDark = theme === "dark";
  const mutedClass = isDark ? "text-[#c9ded0]" : "text-[#718078]";
  const linkClass = isDark
    ? "text-[#f2c78e] focus-visible:ring-[#f2c78e] focus-visible:ring-offset-[#245943]"
    : "text-[#245943] focus-visible:ring-[#377d62] focus-visible:ring-offset-[#f8f7f1]";
  const emailButtonClass = isDark
    ? "border border-white/25 bg-white/10 text-white hover:bg-white/15"
    : "border border-[#c8d4ca] bg-white text-[#245943] hover:bg-[#eef5ed]";
  const dividerClass = isDark ? "bg-white/15" : "bg-[#e3e9e1]";

  return (
    <div aria-label="Account access" className="mt-6">
      <p className={`text-sm leading-6 ${mutedClass}`}>
        Save places, traveler details, and booking history in one account.
      </p>

      <Link
        href={`/Login?callbackUrl=${encodeURIComponent(callbackUrl)}`}
        className={`mt-4 flex min-h-12 w-full items-center justify-center rounded-xl px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${emailButtonClass} ${isDark ? "focus-visible:ring-[#f2c78e] focus-visible:ring-offset-[#245943]" : "focus-visible:ring-[#377d62] focus-visible:ring-offset-[#f8f7f1]"}`}
      >
        Sign in with email
      </Link>

      <div className="my-4 flex items-center gap-3" aria-hidden="true">
        <span className={`h-px flex-1 ${dividerClass}`} />
        <span className={`text-[10px] font-bold uppercase tracking-[0.16em] ${mutedClass}`}>or</span>
        <span className={`h-px flex-1 ${dividerClass}`} />
      </div>

      <GoogleSignInButton
        callbackUrl={signInCallbackUrl}
        tone={isDark ? "dark" : "light"}
        disabled={oauthUnavailable}
      />

      {oauthUnavailable && (
        <p className={`mt-3 text-xs leading-5 ${mutedClass}`}>
          Google sign-in is not configured here. Email and password still work.
        </p>
      )}

      <p className={`mt-4 text-center text-xs leading-5 ${mutedClass}`}>
        New to AeroDrift?{" "}
        <Link
          href={`/Signup?callbackUrl=${encodeURIComponent(callbackUrl)}`}
          className={`font-bold underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${linkClass}`}
        >
          Create account
        </Link>
      </p>
    </div>
  );
}
