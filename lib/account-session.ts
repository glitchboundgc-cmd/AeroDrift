import { getServerSession } from "next-auth";
import { authOptions } from "../auth";
import { prisma } from "./prisma";

export type AccountSession = {
  email: string;
  name: string | null;
  image: string | null;
  provider: "google" | "credentials";
  providerAccountId: string | null;
  emailVerified: boolean;
};

export async function getAccountSession(): Promise<AccountSession | null> {
  const session = await getServerSession(authOptions);
  const user = session?.user;

  if (!user?.email) return null;

  return {
    email: user.email.trim().toLowerCase(),
    name: user.name ?? null,
    image: user.image ?? null,
    provider: user.provider === "google" ? "google" : "credentials",
    providerAccountId: user.providerAccountId ?? null,
    emailVerified: user.emailVerified === true,
  };
}

// Email is unique on User, so both Google and email/password accounts resolve
// to the same row regardless of which provider was used most recently.
export async function findAccountUser(session: AccountSession) {
  return prisma.user.findUnique({ where: { email: session.email } });
}

export async function ensureAccountUser(session: AccountSession) {
  const existing = await findAccountUser(session);

  if (existing) {
    return prisma.user.update({
      where: { id: existing.id },
      data: {
        name: session.name ?? existing.name,
        image: session.image ?? existing.image,
        provider: session.provider,
        ...(session.provider === "google" && session.providerAccountId
          ? { providerAccountId: session.providerAccountId }
          : {}),
        providerEmailVerified: session.emailVerified || existing.providerEmailVerified,
      },
    });
  }

  return prisma.user.create({
    data: {
      email: session.email,
      name: session.name,
      image: session.image,
      provider: session.provider,
      providerAccountId: session.provider === "google" && session.providerAccountId
        ? session.providerAccountId
        : `credentials:${session.email}`,
      providerEmailVerified: session.emailVerified,
    },
  });
}
