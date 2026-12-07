import { NextResponse } from "next/server";
import { prisma } from "../../../../../lib/prisma";
import { hashPassword } from "../../../../../lib/password";
import { validatePassword } from "../../../../../lib/password-policy";
import { hashPasswordResetToken } from "../../../../../lib/password-reset";

class InvalidResetTokenError extends Error {}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Reset details could not be read." }, { status: 400 });
  }

  const record = body && typeof body === "object"
    ? body as { token?: unknown; password?: unknown; confirmPassword?: unknown }
    : {};
  const token = typeof record.token === "string" ? record.token.trim() : "";
  const password = typeof record.password === "string" ? record.password : "";
  const confirmPassword = typeof record.confirmPassword === "string" ? record.confirmPassword : "";

  if (!/^[a-f0-9]{64}$/.test(token)) {
    return NextResponse.json({ error: "This reset link is invalid or has expired." }, { status: 400 });
  }

  if (!confirmPassword || password !== confirmPassword) {
    return NextResponse.json({ error: "The passwords do not match." }, { status: 400 });
  }

  const passwordError = validatePassword(password);
  if (passwordError) {
    return NextResponse.json({ error: passwordError }, { status: 400 });
  }

  let resetToken;
  try {
    resetToken = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashPasswordResetToken(token) },
      include: { user: { select: { id: true, email: true } } },
    });
  } catch {
    return NextResponse.json({ error: "Password could not be reset right now. Try again." }, { status: 503 });
  }

  if (!resetToken || resetToken.usedAt || resetToken.expiresAt.getTime() <= Date.now()) {
    return NextResponse.json({ error: "This reset link is invalid or has expired." }, { status: 400 });
  }

  try {
    const passwordHash = await hashPassword(password);
    const usedAt = new Date();

    await prisma.$transaction(async (transaction) => {
      const consumed = await transaction.passwordResetToken.updateMany({
        where: { id: resetToken.id, usedAt: null, expiresAt: { gt: usedAt } },
        data: { usedAt },
      });

      if (consumed.count !== 1) throw new InvalidResetTokenError();

      await transaction.user.update({
        where: { id: resetToken.userId },
        data: { passwordHash },
      });
      await transaction.passwordResetToken.deleteMany({
        where: { userId: resetToken.userId, NOT: { id: resetToken.id } },
      });
    });

    return NextResponse.json({ ok: true, email: resetToken.user.email });
  } catch (error) {
    if (error instanceof InvalidResetTokenError) {
      return NextResponse.json({ error: "This reset link is invalid or has expired." }, { status: 400 });
    }
    return NextResponse.json({ error: "Password could not be reset right now. Try again." }, { status: 503 });
  }
}
