const AUTH_ERROR_MESSAGES: Record<string, string> = {
  OAuthSignin: "Google sign-in could not start. Check the OAuth client settings and confirm the server can reach Google.",
  OAuthCallback: "Google signed you in, but the callback could not be completed. Try again.",
  OAuthAccountNotLinked: "That email is already linked to another sign-in method.",
  AccessDenied: "Access was cancelled. Choose a Google account to continue.",
  Configuration: "Authentication is misconfigured. Check the authentication environment variables.",
  EmailNotVerified: "Your Google email is not verified, so an account can't be created. Verify it with Google and try again.",
  Callback: "The sign-in callback failed. Try again.",
  Verification: "This sign-in link is no longer valid. Start again.",
};

export function getAuthErrorMessage(authError: string) {
  if (!authError) return "";
  if (authError === "google") return "Google sign-in could not start. Please try again.";

  return AUTH_ERROR_MESSAGES[authError] || "Sign-in could not be completed. Please try again.";
}

export function getSafeAuthDestination(value: string) {
  return value.startsWith("/Login") || value.startsWith("/Signup") ? "/" : value;
}
