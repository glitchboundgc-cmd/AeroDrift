import { NextResponse } from "next/server";
import { ensureAccountUser, getAccountSession } from "../../../../../lib/account-session";
import { hashAccountPin, verifyAndTrackAccountPin } from "../../../../../lib/account-security";
import { prisma } from "../../../../../lib/prisma";

function isStrongPin(pin: string) {
  return /^\d{6}$/.test(pin)
    && !/^([0-9])\1{5}$/.test(pin)
    && pin !== "012345"
    && pin !== "123456"
    && pin !== "654321"
    && pin !== "543210";
}

export async function POST(request: Request) {
  const session = await getAccountSession();
  if (!session) return NextResponse.json({ error: "Sign in again to update your security PIN." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter and confirm a valid six-digit PIN." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Enter and confirm a valid six-digit PIN." }, { status: 400 });
  }

  const values = body as Record<string, unknown>;
  const pin = typeof values.pin === "string" ? values.pin : "";
  const confirmation = typeof values.confirmPin === "string" ? values.confirmPin : "";
  const currentPin = typeof values.currentPin === "string" ? values.currentPin : "";

  if (!isStrongPin(pin)) {
    return NextResponse.json({ error: "Use six digits and avoid repeated or sequential numbers." }, { status: 400 });
  }
  if (pin !== confirmation) return NextResponse.json({ error: "The PIN entries do not match." }, { status: 400 });
  if (values.backupDownloaded !== true || values.backupAcknowledged !== true) {
    return NextResponse.json({ error: "Download the PIN text file and confirm you saved it before setting the PIN." }, { status: 400 });
  }

  try {
    const user = await ensureAccountUser(session);

    if (user.securityPinHash) {
      if (!/^\d{6}$/.test(currentPin)) {
        return NextResponse.json({ error: "Enter your current six-digit PIN to change it." }, { status: 400 });
      }
      const currentCheck = await verifyAndTrackAccountPin(user.id, currentPin);
      if (!currentCheck.ok) {
        return NextResponse.json(
          { error: currentCheck.reason === "locked" ? "Too many incorrect attempts. Try again after the lock period." : "Your current PIN is incorrect." },
          { status: currentCheck.reason === "locked" ? 429 : 401 },
        );
      }
    }

    const securityPinHash = await hashAccountPin(pin);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        securityPinHash,
        securityPinFailedAttempts: 0,
        securityPinLockedUntil: null,
        securityPinVersion: { increment: 1 },
      },
    });

    return NextResponse.json({ ok: true, configured: true });
  } catch (error) {
    console.error("[account/security/pin] PIN update failed.", error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ error: "The security PIN could not be saved. Check the database and encryption secret." }, { status: 503 });
  }
}
