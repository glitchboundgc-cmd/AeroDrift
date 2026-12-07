import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { authOptions, isGoogleOAuthConfigured } from "../../auth"
import { AuthPanel } from "../../components/auth/auth-panel"
import { getAuthErrorMessage, getSafeAuthDestination } from "../../lib/auth-errors"
import { getSafeCallbackUrl } from "../../lib/callback-url"

type SignupPageProps = {
  searchParams: Promise<{
    callbackUrl?: string | string[] | undefined
    error?: string | string[] | undefined
    email?: string | string[] | undefined
  }>
}

const getFirstParam = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value

export default async function SignupPage({ searchParams }: SignupPageProps) {
  const params = await searchParams
  const callbackUrl = getSafeAuthDestination(getSafeCallbackUrl(params.callbackUrl))
  const authError = getFirstParam(params.error) || ""
  const initialEmail = getFirstParam(params.email) || ""
  const session = await getServerSession(authOptions)

  if (session?.user?.email) {
    redirect(callbackUrl === "/" ? "/Account" : callbackUrl)
  }

  const setupCallbackUrl = `/Account/setup?callbackUrl=${encodeURIComponent(callbackUrl)}`

  return (
    <AuthPanel
      intent="create"
      signInCallbackUrl={setupCallbackUrl}
      finalCallbackUrl={callbackUrl}
      errorMessage={getAuthErrorMessage(authError)}
      oauthUnavailable={!isGoogleOAuthConfigured}
      initialEmail={initialEmail}
    />
  )
}
