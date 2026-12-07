import { NextResponse } from "next/server";
import { getAccountSession } from "../../../../lib/account-session";
import { createDuffelOrder, type DuffelOrderDraft } from "../../../../lib/duffel-order";

export async function POST(request: Request) {
  const session = await getAccountSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in to book a flight." }, { status: 401 });
  }

  const token = process.env.DUFFEL_ACCESS_TOKEN;
  if (!token) return NextResponse.json({ error: "Duffel is not configured." }, { status: 503 });

  let draft: DuffelOrderDraft;
  try {
    draft = await request.json() as DuffelOrderDraft;
  } catch {
    return NextResponse.json({ error: "Booking details could not be read." }, { status: 400 });
  }

  try {
    const result = await createDuffelOrder(draft, token);
    if (!result.ok) {
      return NextResponse.json({
        error: result.error,
        ...(result.uncertain ? { uncertain: true } : {}),
      }, { status: result.status });
    }

    return NextResponse.json({
      orderId: result.orderId,
      bookingReference: result.bookingReference,
      documents: result.documents,
      order: result.data,
      departureAt: result.schedule?.departureAt,
      arrivalAt: result.schedule?.arrivalAt,
      departureDate: result.schedule?.departureAt
        ? result.schedule.departureAt.slice(0, 10)
        : undefined,
      departure: result.schedule
        ? result.schedule.departureAt.match(/T(\d{2}:\d{2})/)?.[1]
        : undefined,
      arrival: result.schedule
        ? result.schedule.arrivalAt.match(/T(\d{2}:\d{2})/)?.[1]
        : undefined,
    });
  } catch {
    return NextResponse.json({ error: "Duffel booking is temporarily unavailable." }, { status: 502 });
  }
}
