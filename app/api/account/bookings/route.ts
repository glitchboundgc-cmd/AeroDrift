import { NextResponse } from "next/server";
import { findAccountUser, getAccountSession } from "../../../../lib/account-session";
import { prisma } from "../../../../lib/prisma";
import { toBookingView } from "../../../../lib/bookings";

export async function GET() {
  const session = await getAccountSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in with Google to see bookings." }, { status: 401 });
  }

  try {
    const user = await findAccountUser(session);
    if (!user) return NextResponse.json({ bookings: [] });

    const bookings = await prisma.booking.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return NextResponse.json({ bookings: bookings.map(toBookingView) });
  } catch {
    return NextResponse.json({ error: "Bookings could not be loaded." }, { status: 500 });
  }
}
