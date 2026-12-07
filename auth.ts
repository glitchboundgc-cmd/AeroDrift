import NextAuth, { type NextAuthOptions } from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"
import GoogleProvider from "next-auth/providers/google"
import { prisma } from "./lib/prisma"
import { verifyPassword } from "./lib/password"

// In local development, always derive the callback origin from the request host.
// A stale tunnel URL in .env.local otherwise redirects localhost sign-in to a
// host that no longer exists. NextAuth 4.24 reads AUTH_TRUST_HOST in this mode.
if (process.env.NODE_ENV !== "production") {
  delete process.env.NEXTAUTH_URL
  process.env.AUTH_TRUST_HOST = "true"
}

export const isGoogleOAuthConfigured = Boolean(
  process.env.GOOGLE_CLIENT_ID &&
  process.env.GOOGLE_CLIENT_SECRET &&
  process.env.NEXTAUTH_SECRET,
)

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      id: "credentials",
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = typeof credentials?.email === "string" ? credentials.email.trim().toLowerCase() : ""
        const password = typeof credentials?.password === "string" ? credentials.password : ""
        if (!email || !password) return null

        const user = await prisma.user.findUnique({ where: { email } })
        if (!user?.passwordHash) return null

        const valid = await verifyPassword(password, user.passwordHash)
        if (!valid) return null

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
        }
      },
    }),
    ...(isGoogleOAuthConfigured
      ? [GoogleProvider({
          clientId: process.env.GOOGLE_CLIENT_ID as string,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
        })]
      : []),
  ],
  pages: {
    signIn: "/Login",
    error: "/Login",
  },
  // Keep the signed-in session on this device between visits, so returning
  // travelers go straight to booking instead of signing in again.
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
  secret: process.env.NEXTAUTH_SECRET,
  callbacks: {
    async signIn({ profile }) {
      // Google accounts must have a verified email. Email/password accounts are
      // authenticated by their stored password hash instead.
      if (
        profile &&
        typeof profile === "object" &&
        "email_verified" in profile &&
        profile.email_verified !== true
      ) {
        return "/Login?error=EmailNotVerified"
      }

      return true
    },
    async jwt({ token, account, profile, user }) {
      if (account) {
        token.provider = account.provider
        token.providerAccountId = account.providerAccountId ?? user?.id
      }

      if (profile && typeof profile === "object" && "email_verified" in profile) {
        token.emailVerified = profile.email_verified === true
      }

      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.provider = token.provider
        session.user.providerAccountId = token.providerAccountId
        session.user.emailVerified = token.emailVerified
      }

      return session
    },
  },
}

export default NextAuth(authOptions)
