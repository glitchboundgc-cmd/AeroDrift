import type { Airport } from './airports';

export type DuffelPlace = {
  type?: string;
  iata_code?: string;
  iata_country_code?: string;
  name?: string;
  city_name?: string;
  country_name?: string;
  city?: { name?: string };
  country?: { name?: string };
};

export const duffelHeaders = (token: string) => ({
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json',
  'Duffel-Version': 'v2',
});

export type DuffelOrderPassengerContact = {
  title?: string;
  given_name: string;
  family_name: string;
  email?: string;
};

export async function findDuffelOrderPassengers(
  orderId: string,
  token: string,
): Promise<DuffelOrderPassengerContact[]> {
  const response = await fetch(`https://api.duffel.com/air/orders/${encodeURIComponent(orderId)}`, {
    headers: duffelHeaders(token),
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) return [];

  const data = await response.json();
  const passengers = Array.isArray(data.data?.passengers) ? data.data.passengers : [];

  return passengers
    .filter((passenger: unknown): passenger is Record<string, unknown> => Boolean(passenger) && typeof passenger === 'object')
    .map((passenger: Record<string, unknown>) => ({
      title: typeof passenger.title === 'string' ? passenger.title : undefined,
      given_name: typeof passenger.given_name === 'string' ? passenger.given_name : '',
      family_name: typeof passenger.family_name === 'string' ? passenger.family_name : '',
      email: typeof passenger.email === 'string' ? passenger.email : undefined,
    }))
    .filter((passenger: DuffelOrderPassengerContact) => Boolean(passenger.given_name || passenger.family_name));
}

export async function findPlaces(query: string, token: string): Promise<DuffelPlace[]> {
  const url = new URL('https://api.duffel.com/places/suggestions');
  url.searchParams.set('query', query.trim());
  const response = await fetch(url, {
    headers: duffelHeaders(token),
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Duffel place lookup failed (${response.status}).`);
  }

  const data = await response.json();
  return (data.data as DuffelPlace[] | undefined) || [];
}

export async function findPlace(query: string, token: string) {
  const places = await findPlaces(query, token);
  return places.find((place) => place.type === 'airport' && place.iata_code)
    || places.find((place) => place.iata_code);
}

export function placeToAirport(place: DuffelPlace): Airport {
  const iataCode = place.iata_code?.toUpperCase() || '';
  const name = place.name || `${iataCode} Airport`;
  const city = place.city_name || place.city?.name || '';
  const country = place.country_name || place.country?.name || place.iata_country_code || '';

  return {
    iataCode,
    name,
    city,
    country,
    label: `${name} (${iataCode})${city ? ` · ${city}` : ''}`,
  };
}

export function placesToAirports(places: DuffelPlace[]): Airport[] {
  const cityCountryCode = places.find(
    (place) => place.type === 'city' && place.iata_country_code,
  )?.iata_country_code;
  const airportPlaces = places.filter(
    (place) => place.type === 'airport'
      && typeof place.iata_code === 'string'
      && /^[A-Z]{3}$/i.test(place.iata_code),
  );
  const relevantAirportPlaces = cityCountryCode
    ? airportPlaces.filter((place) => place.iata_country_code === cityCountryCode)
    : airportPlaces;
  const seen = new Set<string>();
  return relevantAirportPlaces
    .map(placeToAirport)
    .filter((airport) => {
      if (seen.has(airport.iataCode)) return false;
      seen.add(airport.iataCode);
      return true;
    });
}
