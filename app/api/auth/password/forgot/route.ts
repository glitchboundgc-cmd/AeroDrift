import { NextResponse } from "next/server";
import { sendPasswordResetEmail } from "../../../../../lib/email";
import { prisma } from "../../../../../lib/prisma";
import {
  createPasswordResetToken,
  getRequestOrigin,
  PASSWORD_RESET_TTL_MS,
} from "../../../../../lib/password-reset";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter an email address." }, { status: 400 });
  }

  const email = body && typeof body === "object" && typeof (body as { email?: unknown }).email === "string"
    ? (body as { email: string }).email.trim().toLowerCase()
    : "";

  if (!EMAIL_PATTERN.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  // Always return the same shape so the endpoint does not confirm whether an
  // account exists. In development the reset link is returned for local testing.
  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, passwordHash: true },
    });

    if (user?.passwordHash) {
      await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });
      const { token, tokenHash } = createPasswordResetToken();
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
        },
      });

      const resetUrl = `${getRequestOrigin(request)}/Reset-password?token=${encodeURIComponent(token)}`;
      const emailResult = await sendPasswordResetEmail({
        to: email,
        resetUrl,
        expiresMinutes: Math.round(PASSWORD_RESET_TTL_MS / 60000),
      });

      if (emailResult.delivered) {
        console.info(`[password-reset] Email sent to ${email} with ${emailResult.provider}.`);
      } else if (process.env.NODE_ENV !== "production") {
        // Development fallback: the link stays visible in the UI and server log.
        console.info(`[password-reset] ${email}: ${resetUrl}`);
        if (emailResult.error) {
          console.warn(`[password-reset] ${emailResult.provider || "email"} delivery failed: ${emailResult.error}`);
        }
      } else {
        console.error(`[password-reset] Email delivery failed for ${emailResult.provider || "provider"}: ${emailResult.error}`);
      }

      return NextResponse.json({
        ok: true,
        ...(process.env.NODE_ENV !== "production"
          ? {
              devResetUrl: resetUrl,
              emailDelivered: emailResult.delivered,
              emailProvider: emailResult.provider,
            }
          : {}),
      });
    }
  } catch {
    // Fall through to the generic response.
  }

  return NextResponse.json({ ok: true });
}
