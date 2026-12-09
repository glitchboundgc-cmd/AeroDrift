import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { authOptions, isGoogleOAuthConfigured } from "../../auth"
import { AuthPanel } from "../../components/auth/auth-panel"
import { getAuthErrorMessage, getSafeAuthDestination } from "../../lib/auth-errors"
import { getSafeCallbackUrl } from "../../lib/callback-url"

type LoginPageProps = {
  searchParams: Promise<{
    callbackUrl?: string | string[] | undefined
    desktopCode?: string | string[] | undefined
    desktopProvider?: string | string[] | undefined
    error?: string | string[] | undefined
    email?: string | string[] | undefined
  }>
}

const getFirstParam = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams
  const callbackUrl = getSafeAuthDestination(getSafeCallbackUrl(params.callbackUrl))
  const authError = getFirstParam(params.error) || ""
  const initialEmail = getFirstParam(params.email) || ""
  const desktopCodeParam = getFirstParam(params.desktopCode) || ""
  const desktopProviderParam = getFirstParam(params.desktopProvider)
  const desktopProvider = desktopProviderParam === "google" || desktopProviderParam === "credentials"
    ? desktopProviderParam
    : undefined
  const desktopCode = desktopProvider && /^[\w-]{40,50}$/.test(desktopCodeParam)
    ? desktopCodeParam
    : undefined
  const session = await getServerSession(authOptions)

  if (session?.user?.email) {
    redirect(callbackUrl === "/" ? "/Account" : callbackUrl)
  }

  const setupCallbackUrl = `/Account/setup?callbackUrl=${encodeURIComponent(callbackUrl)}`

  return (
    <AuthPanel
      intent="sign-in"
      signInCallbackUrl={setupCallbackUrl}
      finalCallbackUrl={callbackUrl}
      errorMessage={getAuthErrorMessage(authError)}
      oauthUnavailable={!isGoogleOAuthConfigured}
      initialEmail={initialEmail}
      desktopCode={desktopCode}
      desktopProvider={desktopProvider}
    />
  )
}
