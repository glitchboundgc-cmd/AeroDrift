import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { findAccountUser, getAccountSession } from "../../../../../lib/account-session";
import { prisma } from "../../../../../lib/prisma";
import { toSavedTravelerRecord } from "../../../../../lib/traveler-records-server";
import { validateSavedTraveler } from "../../../../../lib/traveler-records";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PUT(request: Request, context: RouteContext) {
  const session = await getAccountSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in with Google to edit saved travelers." }, { status: 401 });
  }

  const { id } = await context.params;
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
    const user = await findAccountUser(session);
    if (!user) return NextResponse.json({ error: "Saved traveler not found." }, { status: 404 });

    const existing = await prisma.savedTraveler.findFirst({ where: { id, userId: user.id } });
    if (!existing) return NextResponse.json({ error: "Saved traveler not found." }, { status: 404 });

    const values = validated.value;
    const traveler = await prisma.$transaction(async (transaction) => {
      if (values.isDefault) {
        await transaction.savedTraveler.updateMany({
          where: { userId: user.id, NOT: { id } },
          data: { isDefault: false },
        });
      }

      const updated = await transaction.savedTraveler.update({ where: { id }, data: values });
      const defaultCount = await transaction.savedTraveler.count({ where: { userId: user.id, isDefault: true } });

      if (defaultCount === 0) {
        const fallback = await transaction.savedTraveler.findFirst({
          where: { userId: user.id },
          orderBy: { createdAt: "asc" },
        });
        if (fallback) {
          await transaction.savedTraveler.update({ where: { id: fallback.id }, data: { isDefault: true } });
        }
      }

      return updated;
    });

    return NextResponse.json({ traveler: toSavedTravelerRecord(traveler) });
  } catch (error) {
    return handleDatabaseError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const session = await getAccountSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in with Google to remove saved travelers." }, { status: 401 });
  }

  const { id } = await context.params;

  try {
    const user = await findAccountUser(session);
    if (!user) return NextResponse.json({ error: "Saved traveler not found." }, { status: 404 });

    const existing = await prisma.savedTraveler.findFirst({ where: { id, userId: user.id } });
    if (!existing) return NextResponse.json({ error: "Saved traveler not found." }, { status: 404 });

    await prisma.$transaction(async (transaction) => {
      await transaction.savedTraveler.delete({ where: { id } });
      const defaultCount = await transaction.savedTraveler.count({ where: { userId: user.id, isDefault: true } });

      if (defaultCount === 0) {
        const fallback = await transaction.savedTraveler.findFirst({
          where: { userId: user.id },
          orderBy: { createdAt: "asc" },
        });
        if (fallback) {
          await transaction.savedTraveler.update({ where: { id: fallback.id }, data: { isDefault: true } });
        }
      }
    });

    return NextResponse.json({ ok: true });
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
