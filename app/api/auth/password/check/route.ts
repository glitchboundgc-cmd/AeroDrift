import { NextResponse } from "next/server";
import { prisma } from "../../../../../lib/prisma";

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

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { provider: true, passwordHash: true },
    });

    return NextResponse.json({
      exists: Boolean(user),
      hasPassword: Boolean(user?.passwordHash),
      provider: user?.provider ?? null,
    });
  } catch {
    return NextResponse.json({ error: "Account lookup is unavailable." }, { status: 503 });
  }
}
