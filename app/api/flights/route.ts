import { NextResponse } from 'next/server';
import { duffelHeaders, findPlace } from '../../../lib/duffel';
import { departureWindowMatches, flightClock, flightDate, formatFlightDuration } from '../../../lib/flight-times';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type DuffelSegment = {
  origin?: { iata_code?: string };
  destination?: { iata_code?: string };
  departing_at?: string;
  arriving_at?: string;
  duration?: string;
  marketing_carrier?: { name?: string };
};
type DuffelOffer = {
  id: string;
  total_amount?: string;
  total_currency?: string;
  live_mode?: boolean;
  owner?: { name?: string };
  slices?: { duration?: string; segments?: DuffelSegment[] }[];
  passengers?: { passenger_id?: string }[];
};

const validDepartureWindows = ['any', 'early', 'morning', 'afternoon', 'evening'] as const;

export async function POST(request: Request) {
  const {
    destination,
    destinationLabel,
    departureDate,
    departureTimestamp,
    departureWindow = 'any',
    travelers,
    originQuery,
    originLabel,
    originAirportCode,
    destinationAirportCode,
  } = await request.json();
  const duffelToken = process.env.DUFFEL_ACCESS_TOKEN;
  const hasOriginCode = typeof originAirportCode === 'string' && /^[A-Z]{3}$/.test(originAirportCode);

  if (!duffelToken) {
    return NextResponse.json({ error: 'Flight search is not configured. Add DUFFEL_ACCESS_TOKEN.' }, { status: 503 });
  }

  if (typeof destination !== 'string' || !destination.trim() || typeof departureDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(departureDate) || !Number.isInteger(travelers) || travelers < 1 || !validDepartureWindows.includes(departureWindow)) {
    return NextResponse.json({ error: 'Destination, date, and traveler count are required.' }, { status: 400 });
  }

  const requestedDate = new Date(`${departureDate}T00:00:00Z`);
  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  if (requestedDate.getTime() < todayUtc) {
    return NextResponse.json({ error: 'Choose a future departure date.' }, { status: 400 });
  }

  const searchTimestamp = typeof departureTimestamp === 'string' && !Number.isNaN(Date.parse(departureTimestamp))
    ? departureTimestamp
    : `${departureDate}T00:00:00.000Z`;

  try {
    const originCode = hasOriginCode ? originAirportCode : undefined;
    const destinationCode = typeof destinationAirportCode === 'string' && /^[A-Z]{3}$/.test(destinationAirportCode)
      ? destinationAirportCode
      : undefined;
    const originLookup = originCode
      ? Promise.resolve({ iata_code: originCode })
      : typeof originQuery === 'string' && originQuery.trim()
        ? findPlace(originQuery, duffelToken)
        : Promise.resolve(undefined);
    const destinationLookup = destinationCode
      ? Promise.resolve({ iata_code: destinationCode })
      : findPlace(destination, duffelToken);
    const [destinationPlace, originPlace] = await Promise.all([
      destinationLookup,
      originLookup,
    ]);
    if (!destinationPlace?.iata_code) return NextResponse.json({ error: `No airport found for ${destination}.` }, { status: 404 });
    // Never silently swap the traveler's origin for a server default. A search
    // must use the departure airport the traveler actually chose.
    const resolvedOrigin = originPlace?.iata_code;
    if (!resolvedOrigin) {
      return NextResponse.json({ error: `No airport found for ${originQuery || 'your departure'}. Choose a departure airport.` }, { status: 404 });
    }
    const offersResponse = await fetch('https://api.duffel.com/air/offer_requests', {
      method: 'POST',
      headers: duffelHeaders(duffelToken),
      body: JSON.stringify({
        data: {
          slices: [{ origin: resolvedOrigin, destination: destinationPlace.iata_code, departure_date: departureDate }],
          passengers: Array.from({ length: travelers }, (_, index) => ({ id: `traveler-${index + 1}`, type: 'adult' })),
          cabin_class: 'economy',
        },
      }),
      cache: 'no-store',
    });
    const offersData = await offersResponse.json();
    if (!offersResponse.ok) {
      const providerMessage = offersData.errors?.[0]?.message || offersData.message;
      return NextResponse.json({ error: providerMessage ? `Duffel: ${providerMessage}` : 'Duffel could not return offers for those fields.' }, { status: 502 });
    }

    const offers = (offersData.data?.offers || offersData.data) as DuffelOffer[];
    const flights = offers.map((offer) => {
      const segments = offer.slices?.[0]?.segments || [];
      const first = segments[0];
      const last = segments[segments.length - 1];
      const actualOrigin = first?.origin?.iata_code || resolvedOrigin;
      const actualDestination = last?.destination?.iata_code || destinationPlace.iata_code;
      const departureAt = first?.departing_at;
      const arrivalAt = last?.arriving_at;
      const actualDepartureDate = flightDate(departureAt) || departureDate;
      const actualArrivalDate = flightDate(arrivalAt);
      return {
        id: offer.id,
        airline: first?.marketing_carrier?.name || offer.owner?.name || 'Airline',
        route: `${actualOrigin} -> ${actualDestination}`,
        ...(segments.length > 0 ? { stops: segments.length - 1 } : {}),
        originCode: actualOrigin,
        destinationCode: actualDestination,
        departure: flightClock(departureAt) || 'Time unavailable',
        arrival: flightClock(arrivalAt) || 'Time unavailable',
        ...(departureAt ? { departureAt } : {}),
        ...(arrivalAt ? { arrivalAt } : {}),
        departureDate: actualDepartureDate,
        ...(actualArrivalDate ? { arrivalDate: actualArrivalDate } : {}),
        duration: formatFlightDuration(offer.slices?.[0]?.duration, departureAt, arrivalAt),
        price: Number(offer.total_amount || 0),
        currency: offer.total_currency || 'USD',
        seatsLeft: Math.max(1, offer.passengers?.length || 1),
        liveMode: offer.live_mode === true,
      };
    }).filter((flight) => departureWindow === 'any'
      || (flight.departureAt && departureWindowMatches(flight.departureAt, departureWindow)));

    return NextResponse.json({
      flights,
      departureDate,
      departureWindow,
      departureTimestamp: searchTimestamp,
      provider: 'duffel',
      originCode: resolvedOrigin,
      destinationCode: destinationPlace.iata_code,
      liveMode: offers.some((offer) => offer.live_mode === true),
      // Keep the human labels for the result heading; the route itself uses the
      // actual IATA codes returned by the airline.
      originLabel: originLabel || resolvedOrigin,
      destinationLabel: destinationLabel || destination,
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'The flight provider is temporarily unavailable.' }, { status: 502 });
  }
}
