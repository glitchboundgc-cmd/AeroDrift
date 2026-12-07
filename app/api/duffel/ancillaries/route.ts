import { NextResponse } from "next/server";
import { getOfferAncillaries } from "../../../../lib/duffel-ancillaries";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(request: Request) {
  const token = process.env.DUFFEL_ACCESS_TOKEN;
  if (!token) {
    return NextResponse.json({ error: "Duffel is not configured." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ancillary request could not be read." }, { status: 400 });
  }

  const record = body && typeof body === "object"
    ? body as {
        offerId?: unknown;
        passengers?: unknown;
        seatPreference?: unknown;
        baggagePreference?: unknown;
      }
    : {};
  const offerId = typeof record.offerId === "string" ? record.offerId.trim() : "";

  if (!/^off_[A-Za-z0-9]+$/.test(offerId)) {
    return NextResponse.json({ error: "A valid flight offer is required." }, { status: 400 });
  }

  const requestPassengers = Array.isArray(record.passengers)
    ? record.passengers.slice(0, 12).map((passenger) => {
        const value = passenger && typeof passenger === "object"
          ? passenger as { seatPreference?: unknown; baggagePreference?: unknown }
          : {};
        return {
          seatPreference: typeof value.seatPreference === "string" ? value.seatPreference : undefined,
          baggagePreference: typeof value.baggagePreference === "string" ? value.baggagePreference : undefined,
        };
      })
    : [{
        seatPreference: typeof record.seatPreference === "string" ? record.seatPreference : undefined,
        baggagePreference: typeof record.baggagePreference === "string" ? record.baggagePreference : undefined,
      }];

  try {
    const result = await getOfferAncillaries(offerId, token, requestPassengers);

    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Seats and bags could not be loaded." }, { status: 502 });
  }
}
