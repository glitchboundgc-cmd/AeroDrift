import { duffelHeaders } from "./duffel";

export type SeatPosition = "window" | "aisle" | "middle";

export type SeatAncillary = {
  id: string;
  designator: string;
  position: SeatPosition;
  amount: number;
  currency: string;
  passengerId: string;
};

export type BagAncillary = {
  id: string;
  name: string;
  amount: number;
  currency: string;
  maximumQuantity: number;
};

export type PassengerAncillaries = {
  index: number;
  passengerId: string;
  seats: SeatAncillary[];
  recommendedSeatId: string | null;
};

export type AncillariesResult = {
  passengers: PassengerAncillaries[];
  bags: BagAncillary[];
  currency: string;
  recommendedBagIds: string[];
  message: string;
};

export type AncillaryPreference = {
  seatPreference?: string;
  baggagePreference?: string;
};

type SeatMapService = {
  id?: string;
  total_amount?: string;
  total_currency?: string;
  passenger_id?: string;
};

type SeatMapElement = {
  type?: string;
  designator?: string | null;
  available_services?: SeatMapService[];
};

type SeatMapSection = {
  elements?: SeatMapElement[];
};

type SeatMapRow = {
  sections?: SeatMapSection[];
};

type SeatMapCabin = {
  rows?: SeatMapRow[];
};

type OfferService = {
  id?: string;
  type?: string;
  total_amount?: string;
  total_currency?: string;
  maximum_quantity?: number;
  metadata?: Record<string, unknown>;
};

type OfferResponse = {
  data?: {
    total_currency?: string;
    passengers?: Array<{ id?: string }>;
    available_services?: OfferService[];
  };
};

type SeatMapResponse = {
  data?: Array<{ cabins?: SeatMapCabin[] }>;
};

const rowNumber = (designator: string) => Number(designator.match(/\d+/)?.[0] || 0);

function seatPosition(
  sectionIndex: number,
  elementIndex: number,
  seatCount: number,
  sectionCount: number,
): SeatPosition {
  const isWindow = (sectionIndex === 0 && elementIndex === 0)
    || (sectionIndex === sectionCount - 1 && elementIndex === seatCount - 1);
  if (isWindow) return "window";

  const isAisle = (sectionIndex > 0 && elementIndex === 0)
    || (sectionIndex < sectionCount - 1 && elementIndex === seatCount - 1);
  return isAisle ? "aisle" : "middle";
}

function recommendSeat(seats: SeatAncillary[], preference: string | undefined) {
  if (preference === "window" || preference === "aisle") {
    return seats.find((seat) => seat.position === preference);
  }

  if (preference === "extra-legroom") {
    return seats
      .filter((seat) => rowNumber(seat.designator) <= 8)
      .sort((left, right) => left.amount - right.amount || rowNumber(left.designator) - rowNumber(right.designator))[0]
      || seats[0];
  }

  return undefined;
}

async function fetchOffer(offerId: string, token: string) {
  const response = await fetch(`https://api.duffel.com/air/offers/${encodeURIComponent(offerId)}`, {
    headers: duffelHeaders(token),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Duffel offer lookup failed (${response.status}).`);
  }

  return response.json() as Promise<OfferResponse>;
}

async function fetchSeatMap(offerId: string, token: string) {
  const response = await fetch(`https://api.duffel.com/air/seat_maps?offer_id=${encodeURIComponent(offerId)}`, {
    headers: duffelHeaders(token),
    cache: "no-store",
  });

  if (!response.ok) return {} as SeatMapResponse;
  return response.json() as Promise<SeatMapResponse>;
}

export async function getOfferAncillaries(
  offerId: string,
  token: string,
  preferences: AncillaryPreference[],
): Promise<AncillariesResult> {
  const [offer, seatData] = await Promise.all([
    fetchOffer(offerId, token),
    fetchSeatMap(offerId, token),
  ]);

  const currency = offer.data?.total_currency || "USD";
  const offerPassengerIds = (offer.data?.passengers || [])
    .map((passenger) => passenger.id || "")
    .filter(Boolean);

  const cabins: SeatMapCabin[] = (seatData.data || []).flatMap((map) => map.cabins || []);
  const seatsByPassenger = new Map<string, Map<string, SeatAncillary>>();
  const discoveredPassengerIds: string[] = [];

  for (const cabin of cabins) {
    for (const row of cabin.rows || []) {
      const sections = row.sections || [];

      sections.forEach((section, sectionIndex) => {
        const seatElements = (section.elements || []).filter((element) => element.type === "seat");

        seatElements.forEach((element, elementIndex) => {
          if (!element.designator) return;

          const position = seatPosition(sectionIndex, elementIndex, seatElements.length, sections.length);

          for (const service of element.available_services || []) {
            if (!service.id) continue;

            const amount = Number(service.total_amount || 0);
            if (!Number.isFinite(amount)) continue;

            const passengerId = service.passenger_id
              || (offerPassengerIds.length === 1 ? offerPassengerIds[0] : "");
            if (!passengerId) continue;

            if (!discoveredPassengerIds.includes(passengerId)) discoveredPassengerIds.push(passengerId);

            const passengerSeats = seatsByPassenger.get(passengerId) || new Map<string, SeatAncillary>();
            const existing = passengerSeats.get(element.designator);
            if (!existing || existing.amount > amount) {
              passengerSeats.set(element.designator, {
                id: service.id,
                designator: element.designator,
                position,
                amount,
                currency: service.total_currency || currency,
                passengerId,
              });
            }
            seatsByPassenger.set(passengerId, passengerSeats);
          }
        });
      });
    }
  }

  const passengerIds = offerPassengerIds.length > 0
    ? offerPassengerIds
    : discoveredPassengerIds.length > 0
      ? discoveredPassengerIds
      : Array.from({ length: Math.max(1, preferences.length) }, (_, index) => `passenger-${index + 1}`);

  const passengers: PassengerAncillaries[] = passengerIds.map((passengerId, index) => {
    const seats = [...(seatsByPassenger.get(passengerId)?.values() || [])]
      .sort((left, right) => left.amount - right.amount || rowNumber(left.designator) - rowNumber(right.designator))
      .slice(0, 100);
    const recommended = recommendSeat(seats, preferences[index]?.seatPreference);

    return {
      index,
      passengerId,
      seats,
      recommendedSeatId: recommended?.id || null,
    };
  });

  const bags: BagAncillary[] = (offer.data?.available_services || [])
    .filter((service) => {
      const type = `${service.type || ""} ${service.metadata?.type || ""} ${service.metadata?.name || ""}`.toLowerCase();
      return type.includes("bag") || type.includes("baggage");
    })
    .map((service) => ({
      id: service.id || "",
      name: typeof service.metadata?.name === "string"
        ? service.metadata.name
        : service.type === "baggage" ? "Extra bag" : "Baggage",
      amount: Number(service.total_amount || 0),
      currency: service.total_currency || currency,
      maximumQuantity: Math.max(1, Number(service.maximum_quantity || 1)),
    }))
    .filter((bag) => bag.id && Number.isFinite(bag.amount));

  const wantsCheckedBag = preferences.some((preference) => preference.baggagePreference === "checked-bag");
  const recommendedBagIds = wantsCheckedBag && bags.length > 0
    ? [bags.slice().sort((left, right) => left.amount - right.amount)[0].id]
    : [];

  const messages: string[] = [];
  if (passengers.every((passenger) => passenger.seats.length === 0)) {
    messages.push("Paid seat selection is not published for this fare.");
  }
  if (bags.length === 0) messages.push("Extra bags are not sold online for this fare.");

  return {
    passengers,
    bags,
    currency,
    recommendedBagIds,
    message: messages.join(" "),
  };
}
