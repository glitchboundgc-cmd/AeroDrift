import { NextResponse } from "next/server";
import { ensureAccountUser, getAccountSession } from "../../../../lib/account-session";
import {
  createDesktopLoginCode,
  getSafeDesktopCallbackUrl,
  hashDesktopLoginCode,
  isDesktopAuthState,
} from "../../../../lib/desktop-auth";
import { prisma } from "../../../../lib/prisma";

const codeLifetimeMs = 2 * 60 * 1000;

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const state = requestUrl.searchParams.get("state") || "";
  if (!isDesktopAuthState(state)) {
    return NextResponse.json({ error: "Desktop sign-in state is invalid or expired." }, { status: 400 });
  }

  const callbackUrl = getSafeDesktopCallbackUrl(requestUrl.searchParams.get("callbackUrl"));
  const session = await getAccountSession();
  if (!session) {
    const loginUrl = new URL("/desktop-login", requestUrl.origin);
    loginUrl.searchParams.set("state", state);
    loginUrl.searchParams.set("callbackUrl", callbackUrl);
    return NextResponse.redirect(loginUrl);
  }

  try {
    const user = await ensureAccountUser(session);
    const code = createDesktopLoginCode();
    await prisma.desktopLoginCode.create({
      data: {
        userId: user.id,
        codeHash: hashDesktopLoginCode(code),
        provider: session.provider,
        providerAccountId: user.providerAccountId,
        emailVerified: session.emailVerified,
        expiresAt: new Date(Date.now() + codeLifetimeMs),
      },
    });

    const deepLink = new URL("aerodrift://auth");
    deepLink.searchParams.set("code", code);
    deepLink.searchParams.set("state", state);
    deepLink.searchParams.set("provider", session.provider);

    return new Response(null, {
      status: 303,
      headers: {
        Location: deepLink.href,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Could not create the one-time AeroDrift desktop sign-in code.", error);
    return NextResponse.json({ error: "Desktop sign-in could not be completed. Try again." }, { status: 503 });
  }
}
