import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAccountSession } from "../../../../../lib/account-session";
import {
  billingAccessCookieName,
  billingAccessTtlSeconds,
  createBillingAccessToken,
  verifyAndTrackAccountPin,
} from "../../../../../lib/account-security";
import { prisma } from "../../../../../lib/prisma";

export async function POST(request: Request) {
  const session = await getAccountSession();
  if (!session) return NextResponse.json({ error: "Sign in again to view billing details." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter your six-digit billing PIN." }, { status: 400 });
  }

  const pin = body && typeof body === "object" && !Array.isArray(body)
    ? (body as Record<string, unknown>).pin
    : undefined;
  if (typeof pin !== "string" || !/^\d{6}$/.test(pin)) {
    return NextResponse.json({ error: "Enter your six-digit billing PIN." }, { status: 400 });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email: session.email },
      select: { id: true, securityPinHash: true },
    });
    if (!user) return NextResponse.json({ error: "Account details could not be found." }, { status: 404 });
    if (!user.securityPinHash) {
      return NextResponse.json({ error: "Set a billing PIN in Settings before saving or viewing this address." }, { status: 409 });
    }

    const result = await verifyAndTrackAccountPin(user.id, pin);
    if (!result.ok) {
      if (result.reason === "locked") {
        return NextResponse.json(
          { error: `Too many incorrect attempts. Try again in about ${Math.ceil(result.retryAfterSeconds / 60)} minutes.` },
          { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } },
        );
      }
      return NextResponse.json(
        { error: `That PIN is incorrect. ${result.attemptsRemaining} attempts remain before a temporary lock.` },
        { status: 401 },
      );
    }

    const response = NextResponse.json(
      { ok: true, expiresIn: billingAccessTtlSeconds },
      { headers: { "Cache-Control": "no-store, private" } },
    );
    response.cookies.set({
      name: billingAccessCookieName,
      value: createBillingAccessToken(user.id, result.pinVersion),
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/api/account/billing-address",
      maxAge: billingAccessTtlSeconds,
    });
    return response;
  } catch (error) {
    console.error("[account/billing-address/verify] PIN verification failed.", error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ error: "Billing details could not be unlocked. Please try again." }, { status: 503 });
  }
}

export async function DELETE() {
  const session = await getAccountSession();
  if (!session) return NextResponse.json({ error: "Sign in again to lock billing details." }, { status: 401 });

  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: billingAccessCookieName,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/account/billing-address",
    maxAge: 0,
  });
  const cookieStore = await cookies();
  cookieStore.delete(billingAccessCookieName);
  return response;
}
