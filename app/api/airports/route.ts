import { NextResponse } from 'next/server';
import { findPlaces, placesToAirports } from '../../../lib/duffel';
import { getCountryName } from '../../../lib/profile-options';

type AirportRequest = {
  query?: string;
  city?: string;
  country?: string;
  countryCode?: string;
};

export async function POST(request: Request) {
  const duffelToken = process.env.DUFFEL_ACCESS_TOKEN;

  if (!duffelToken) {
    return NextResponse.json({ error: 'Airport search is not configured. Add DUFFEL_ACCESS_TOKEN.' }, { status: 503 });
  }

  let body: AirportRequest;
  try {
    body = await request.json() as AirportRequest;
  } catch {
    return NextResponse.json({ error: 'Airport search query is required.' }, { status: 400 });
  }

  const query = typeof body.query === 'string' ? body.query.trim() : '';
  const city = typeof body.city === 'string' ? body.city.trim() : '';
  const country = typeof body.country === 'string' ? body.country.trim() : '';
  const countryCode = typeof body.countryCode === 'string' ? body.countryCode.trim().toUpperCase() : '';
  const countryQuery = country || (/^[A-Z]{2}$/.test(countryCode) ? getCountryName(countryCode) : countryCode);
  const searches = [
    query,
    city && country ? `${city}, ${country}` : city,
    countryQuery,
  ].filter((term, index, values): term is string => Boolean(term) && values.indexOf(term) === index);

  if (searches.length === 0) {
    return NextResponse.json({ error: 'Airport search query is required.' }, { status: 400 });
  }

  try {
    const placeGroups = await Promise.all(searches.map((term) => findPlaces(term, duffelToken)));
    const airports = placesToAirports(placeGroups.flat());
    return NextResponse.json({ airports });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Airport lookup failed.' }, { status: 502 });
  }
}
