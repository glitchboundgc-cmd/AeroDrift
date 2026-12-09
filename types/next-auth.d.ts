import type { DefaultSession } from "next-auth";


declare module "next-auth" {
  interface User {
    authProvider?: "google" | "credentials";
    authProviderAccountId?: string;
    authEmailVerified?: boolean;
  }

  interface Session {
    user: {
      provider?: string;
      providerAccountId?: string;
      emailVerified?: boolean;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    provider?: string;
    providerAccountId?: string;
    emailVerified?: boolean;
  }
}
