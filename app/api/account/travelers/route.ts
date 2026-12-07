import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { ensureAccountUser, findAccountUser, getAccountSession } from "../../../../lib/account-session";
import { prisma } from "../../../../lib/prisma";
import { toSavedTravelerRecord } from "../../../../lib/traveler-records-server";
import { MAX_SAVED_TRAVELERS, validateSavedTraveler } from "../../../../lib/traveler-records";

export async function GET() {
  const session = await getAccountSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in with Google to use saved travelers." }, { status: 401 });
  }

  try {
    const user = await findAccountUser(session);
    if (!user) return NextResponse.json({ travelers: [] });

    const travelers = await prisma.savedTraveler.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    });

    return NextResponse.json({ travelers: travelers.map(toSavedTravelerRecord) });
  } catch (error) {
    return handleDatabaseError(error);
  }
}

export async function POST(request: Request) {
  const session = await getAccountSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in with Google to save travelers." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Traveler details could not be read." }, { status: 400 });
  }

  const validated = validateSavedTraveler(body);
  if (!validated.ok) {
    return NextResponse.json(
      { error: "Please check the highlighted fields.", fieldErrors: validated.fieldErrors },
      { status: 400 },
    );
  }

  try {
    const user = await ensureAccountUser(session);
    const count = await prisma.savedTraveler.count({ where: { userId: user.id } });
    if (count >= MAX_SAVED_TRAVELERS) {
      return NextResponse.json(
        { error: `You can save up to ${MAX_SAVED_TRAVELERS} travelers. Remove one before adding another.` },
        { status: 409 },
      );
    }

    const values = validated.value;
    const makeDefault = values.isDefault || count === 0;

    const traveler = await prisma.$transaction(async (transaction) => {
      if (makeDefault) {
        await transaction.savedTraveler.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
      }

      return transaction.savedTraveler.create({
        data: { ...values, isDefault: makeDefault, userId: user.id },
      });
    });

    return NextResponse.json({ traveler: toSavedTravelerRecord(traveler) }, { status: 201 });
  } catch (error) {
    return handleDatabaseError(error);
  }
}

function handleDatabaseError(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return NextResponse.json(
      { error: "The traveler database is unavailable. Check DATABASE_URL and try again." },
      { status: 503 },
    );
  }

  return NextResponse.json({ error: "Saved travelers could not be updated." }, { status: 500 });
}
