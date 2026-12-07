import { NextResponse } from 'next/server';
import { getCountryName } from '../../../lib/profile-options';

const regionByCountry = new Map([
  ['IN', 'india'],
  ['AE', 'middleEast'], ['SA', 'middleEast'], ['QA', 'middleEast'], ['IL', 'middleEast'],
  ['NG', 'africa'], ['GH', 'africa'], ['KE', 'africa'], ['ZA', 'africa'], ['EG', 'africa'],
  ['SG', 'asia'], ['MY', 'asia'], ['TH', 'asia'], ['ID', 'asia'], ['PH', 'asia'], ['JP', 'asia'], ['KR', 'asia'], ['CN', 'asia'],
]);

type LocationResult = {
  city: string;
  country: string;
  countryName: string;
};

type LocationProvider = 'ipapi' | 'ipwho' | 'ipinfo';

const emptyLocation = { city: '', country: '', countryName: '', region: 'default' };
const providerTimeoutMs = 3500;

function normalizeLocation(data: Record<string, unknown>, provider: LocationProvider): LocationResult {
  if (provider === 'ipwho') {
    return {
      city: typeof data.city === 'string' ? data.city : '',
      country: typeof data.country_code === 'string' ? data.country_code : '',
      countryName: typeof data.country === 'string' ? data.country : '',
    };
  }

  if (provider === 'ipinfo') {
    return {
      city: typeof data.city === 'string' ? data.city : '',
      country: typeof data.country === 'string' ? data.country : '',
      countryName: typeof data.country_name === 'string' ? data.country_name : '',
    };
  }

  return {
    city: typeof data.city === 'string' ? data.city : '',
    country: typeof data.country_code === 'string' ? data.country_code : '',
    countryName: typeof data.country_name === 'string' ? data.country_name : '',
  };
}

async function getLocationFromProvider(url: string, provider: LocationProvider) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), providerTimeoutMs);

  try {
    const response = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || !contentType.includes('application/json')) return null;

    const data = await response.json() as Record<string, unknown>;
    if (provider === 'ipwho' && data.success === false) return null;

    const location = normalizeLocation(data, provider);
    return location.country || location.countryName ? location : null;
  } finally {
    clearTimeout(timeout);
  }
}

function isPrivateAddress(value: string) {
  return value === '::1'
    || value.startsWith('127.')
    || value.startsWith('10.')
    || value.startsWith('192.168.')
    || /^172\.(1[6-9]|2\d|3[0-1])\./.test(value)
    || value.toLowerCase().startsWith('fc')
    || value.toLowerCase().startsWith('fd');
}

export async function GET(request: Request) {
  const forwardedFor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const requestIp = forwardedFor || request.headers.get('x-real-ip')?.trim() || '';
  const publicIp = requestIp && !isPrivateAddress(requestIp) ? requestIp : '';
  const ipapiUrl = publicIp ? `https://ipapi.co/${publicIp}/json/` : 'https://ipapi.co/json/';
  const ipwhoUrl = publicIp ? `https://ipwho.is/${publicIp}` : 'https://ipwho.is/';
  const providers: Array<[string, LocationProvider]> = [
    [ipapiUrl, 'ipapi'],
    [ipwhoUrl, 'ipwho'],
    ['https://ipinfo.io/json', 'ipinfo'],
  ];

  const hintedCountry = request.headers.get('x-vercel-ip-country') || request.headers.get('cf-ipcountry');
  if (hintedCountry && /^[A-Z]{2}$/.test(hintedCountry)) {
    return NextResponse.json({
      ...emptyLocation,
      country: hintedCountry,
      countryName: getCountryName(hintedCountry),
      region: regionByCountry.get(hintedCountry) || 'default',
    });
  }

  const results = await Promise.all(providers.map(async ([url, provider]) => {
    try {
      return await getLocationFromProvider(url, provider);
    } catch {
      return null;
    }
  }));
  const location = results.find((result): result is LocationResult => Boolean(result));

  if (location) {
    return NextResponse.json({
      ...location,
      region: regionByCountry.get(location.country) || 'default',
    });
  }

  return NextResponse.json({ ...emptyLocation, error: 'Location could not be detected.' }, { status: 503 });
}

export async function POST(request: Request) {
  const { latitude, longitude } = await request.json();
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;

  if (!apiKey || typeof latitude !== 'number' || typeof longitude !== 'number') {
    return NextResponse.json({ country: '', region: 'default' });
  }

  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
  url.searchParams.set('latlng', `${latitude},${longitude}`);
  url.searchParams.set('key', apiKey);
  const response = await fetch(url);
  const data = await response.json();
  const country = data.results?.flatMap((result: { address_components?: { types: string[]; short_name: string; long_name: string }[] }) => result.address_components || [])
    .find((component: { types: string[] }) => component.types.includes('country'));

  return NextResponse.json({
    country: country?.short_name || '',
    countryName: country?.long_name || '',
    region: regionByCountry.get(country?.short_name) || 'default',
  });
}
