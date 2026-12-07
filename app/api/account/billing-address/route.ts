import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAccountSession } from "../../../../lib/account-session";
import {
  billingAccessCookieName,
  decryptBillingAddress,
  encryptBillingAddress,
  hasBillingAccess,
} from "../../../../lib/account-security";
import { COUNTRY_CODES } from "../../../../lib/profile-options";
import { prisma } from "../../../../lib/prisma";

type BillingAddress = {
  line1: string;
  line2: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
};

function cleanText(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, maxLength) : "";
}

function validateAddress(value: unknown): BillingAddress | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const address: BillingAddress = {
    line1: cleanText(body.line1, 120),
    line2: cleanText(body.line2, 120),
    city: cleanText(body.city, 80),
    region: cleanText(body.region, 80),
    postalCode: cleanText(body.postalCode, 24),
    country: cleanText(body.country, 2).toUpperCase(),
  };
  if (!address.line1 || !address.city || !address.postalCode || !COUNTRY_CODES.has(address.country)) return null;
  return address;
}

async function getUnlockedUser() {
  const session = await getAccountSession();
  if (!session) return { error: "Sign in again to access saved billing details.", status: 401 as const };

  const user = await prisma.user.findUnique({
    where: { email: session.email },
    select: {
      id: true,
      securityPinHash: true,
      securityPinVersion: true,
      savedBillingAddressEncrypted: true,
      savedBillingAddressUpdatedAt: true,
    },
  });
  if (!user) return { error: "Account details could not be found.", status: 404 as const };

  const cookieStore = await cookies();
  const token = cookieStore.get(billingAccessCookieName)?.value;
  if (!user.securityPinHash || !hasBillingAccess(token, user.id, user.securityPinVersion)) {
    return { error: "Enter your billing PIN to unlock this information.", status: 423 as const };
  }

  return { user } as const;
}

export async function GET() {
  try {
    const access = await getUnlockedUser();
    if ("error" in access) return NextResponse.json({ error: access.error }, { status: access.status });

    const address = access.user.savedBillingAddressEncrypted
      ? JSON.parse(decryptBillingAddress(access.user.savedBillingAddressEncrypted)) as BillingAddress
      : null;
    return NextResponse.json(
      { ok: true, address, updatedAt: access.user.savedBillingAddressUpdatedAt?.toISOString() || null },
      { headers: { "Cache-Control": "no-store, private" } },
    );
  } catch (error) {
    console.error("[account/billing-address] Saved address could not be read.", error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ error: "Saved billing details could not be read." }, { status: 503 });
  }
}

export async function PUT(request: Request) {
  try {
    const access = await getUnlockedUser();
    if ("error" in access) return NextResponse.json({ error: access.error }, { status: access.status });

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Enter a valid billing address." }, { status: 400 });
    }
    const address = validateAddress(body && typeof body === "object" ? (body as Record<string, unknown>).address : null);
    if (!address) return NextResponse.json({ error: "Complete the address, city, postal code, and country." }, { status: 400 });

    await prisma.user.update({
      where: { id: access.user.id },
      data: {
        savedBillingAddressEncrypted: encryptBillingAddress(JSON.stringify(address)),
        savedBillingAddressUpdatedAt: new Date(),
      },
    });
    return NextResponse.json({ ok: true, updatedAt: new Date().toISOString() }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("[account/billing-address] Saved address could not be written.", error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ error: "Billing details could not be saved. Please try again." }, { status: 503 });
  }
}

export async function DELETE() {
  try {
    const access = await getUnlockedUser();
    if ("error" in access) return NextResponse.json({ error: access.error }, { status: access.status });

    await prisma.user.update({
      where: { id: access.user.id },
      data: { savedBillingAddressEncrypted: null, savedBillingAddressUpdatedAt: null },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[account/billing-address] Saved address could not be deleted.", error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ error: "Billing details could not be deleted." }, { status: 503 });
  }
}
