import Link from "next/link";
import { CredentialsForm } from "./credentials-form";
import { GoogleSignInButton } from "./google-sign-in-button";
import { AuthFrame } from "./auth-frame";

type AuthIntent = "sign-in" | "create";

type AuthPanelProps = {
  intent: AuthIntent;
  /** Destination handed to the authentication provider after success. */
  signInCallbackUrl: string;
  /** Destination used by links that swap between sign-in and create-account. */
  finalCallbackUrl: string;
  errorMessage: string;
  oauthUnavailable: boolean;
  initialEmail?: string;
  desktopCode?: string;
  desktopProvider?: "google" | "credentials";
};

const panelCopy: Record<AuthIntent, {
  eyebrow: string;
  heading: string;
  helper: string;
  switchLead: string;
  switchLabel: string;
  switchHref: (callbackUrl: string) => string;
}> = {
  "sign-in": {
    eyebrow: "Account access",
    heading: "Sign in",
    helper: "Use the email on your AeroDrift account. Saved travelers and bookings are waiting.",
    switchLead: "New to AeroDrift?",
    switchLabel: "Create account",
    switchHref: (callbackUrl) => `/Signup?callbackUrl=${encodeURIComponent(callbackUrl)}`,
  },
  create: {
    eyebrow: "New account",
    heading: "Create your account",
    helper: "Save traveler details once, then reuse them at checkout on any device.",
    switchLead: "Already have an account?",
    switchLabel: "Sign in",
    switchHref: (callbackUrl) => `/Login?callbackUrl=${encodeURIComponent(callbackUrl)}`,
  },
};

export function AuthPanel({
  intent,
  signInCallbackUrl,
  finalCallbackUrl,
  errorMessage,
  oauthUnavailable,
  initialEmail,
  desktopCode,
  desktopProvider,
}: AuthPanelProps) {
  const copy = panelCopy[intent];

  return (
    <AuthFrame
      eyebrow={copy.eyebrow}
      title={copy.heading}
      description={copy.helper}
      backHref="/"
      backLabel="Back to search"
    >
      {errorMessage && (
        <p role="alert" className="mb-4 rounded-lg border border-danger/25 bg-[#fbeeea] px-3 py-2 text-xs leading-5 text-danger">
          {errorMessage}
        </p>
      )}

      <CredentialsForm
        intent={intent}
        signInCallbackUrl={signInCallbackUrl}
        finalCallbackUrl={finalCallbackUrl}
        initialEmail={initialEmail}
      />

      <div className="my-5 flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted">or continue with</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <GoogleSignInButton
        callbackUrl={signInCallbackUrl}
        desktopCode={desktopCode}
        desktopProvider={desktopProvider}
        disabled={oauthUnavailable}
      />

      {oauthUnavailable && (
        <p className="mt-3 text-[11px] leading-5 text-muted">
          Google sign-in is not configured in this environment. Email and password still work.
        </p>
      )}

      <div className="mt-6 border-t border-line pt-4 text-center">
        <p className="text-xs text-muted">
          {copy.switchLead}{" "}
          <Link
            href={copy.switchHref(finalCallbackUrl)}
            className="font-bold text-forest underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2"
          >
            {copy.switchLabel}
          </Link>
        </p>
        <Link
          href="/"
          className="mt-3 inline-block text-[11px] font-semibold text-muted underline-offset-4 transition hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
        >
          Return to AeroDrift
        </Link>
      </div>
    </AuthFrame>
  );
}
