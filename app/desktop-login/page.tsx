import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions, isGoogleOAuthConfigured } from "../../auth";
import { AuthFrame } from "../../components/auth/auth-frame";
import { GoogleSignInButton } from "../../components/auth/google-sign-in-button";
import { getSafeDesktopCallbackUrl, isDesktopAuthState } from "../../lib/desktop-auth";

type DesktopLoginPageProps = {
  searchParams: Promise<{
    callbackUrl?: string | string[];
    state?: string | string[];
  }>;
};

const firstValue = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] || "" : value || "";

export default async function DesktopLoginPage({ searchParams }: DesktopLoginPageProps) {
  const params = await searchParams;
  const state = firstValue(params.state);
  const callbackUrl = getSafeDesktopCallbackUrl(firstValue(params.callbackUrl) || null);
  const validState = isDesktopAuthState(state);
  const completeUrl = `/api/desktop-auth/complete?${new URLSearchParams({ state, callbackUrl }).toString()}`;
  const session = await getServerSession(authOptions);

  if (validState && session?.user?.email) {
    redirect(completeUrl);
  }

  return (
    <AuthFrame
      eyebrow="AeroDrift desktop"
      title="Continue sign-in"
      description="Sign in with Google in your browser. AeroDrift will reopen when your account is ready."
      backHref="/"
      backLabel="Back to AeroDrift"
    >
      {!validState ? (
        <p role="alert" className="rounded-lg border border-danger/25 bg-[#fbeeea] px-3 py-2 text-xs leading-5 text-danger">
          This desktop sign-in request has expired. Return to AeroDrift and try again.
        </p>
      ) : isGoogleOAuthConfigured ? (
        <GoogleSignInButton callbackUrl={completeUrl} label="Continue with Google" />
      ) : (
        <p role="alert" className="rounded-lg border border-danger/25 bg-[#fbeeea] px-3 py-2 text-xs leading-5 text-danger">
          Google sign-in is not configured for this app. Contact the app administrator.
        </p>
      )}
    </AuthFrame>
  );
}
