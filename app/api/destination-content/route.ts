import { NextResponse } from 'next/server';
import { isKnownDestinationName, type DestinationContent } from '../../../lib/destinations';

type Summary = {
  extract?: string;
  originalimage?: { source?: string };
  thumbnail?: { source?: string };
  content_urls?: { desktop?: { page?: string } };
};

type CommonsImageInfo = {
  thumburl?: string;
  descriptionurl?: string;
  url?: string;
  mime?: string;
  extmetadata?: Record<string, { value?: string }>;
};

type CommonsResponse = {
  query?: {
    pages?: Record<string, { title?: string; imageinfo?: CommonsImageInfo[] }>;
  };
};

const cacheDurationSeconds = 86_400;
const wikimediaHeaders = {
  Accept: 'application/json',
  'User-Agent': 'AeroDrift/1.0 (destination cards)',
};

async function fetchSummary(project: 'en.wikivoyage.org' | 'en.wikipedia.org', place: string) {
  const title = encodeURIComponent(place.trim().replace(/\s+/g, '_'));
  const response = await fetch(`https://${project}/api/rest_v1/page/summary/${title}`, {
    headers: wikimediaHeaders,
    next: { revalidate: cacheDurationSeconds },
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Wikimedia summary lookup failed (${response.status}).`);
  return await response.json() as Summary;
}

function cleanMetadataText(value?: string) {
  return (value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function imageFromInfo(info?: CommonsImageInfo, fileTitle = '') {
  const metadata = info?.extmetadata;
  const licenseName = cleanMetadataText(metadata?.LicenseShortName?.value);
  const sourceUrl = info?.descriptionurl;
  const imageUrl = info?.thumburl || info?.url;
  if (!imageUrl || !sourceUrl || !licenseName) return null;
  if (info.mime && !['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(info.mime)) return null;

  const imageDescription = cleanMetadataText([
    fileTitle,
    metadata?.ObjectName?.value,
    metadata?.ImageDescription?.value,
  ].join(' '));
  if (/\b(maps?|locator|flag|coat of arms|logo|diagram|chart|emblem)\b/i.test(imageDescription)) return null;

  const licenseCandidate = metadata?.LicenseUrl?.value;
  const licenseUrl = licenseCandidate?.startsWith('https://')
    ? licenseCandidate
    : 'https://commons.wikimedia.org/wiki/Commons:Licensing';

  return {
    url: imageUrl,
    sourceUrl,
    attribution: cleanMetadataText(metadata?.Attribution?.value || metadata?.Artist?.value)
      || 'Wikimedia Commons contributor',
    licenseName,
    licenseUrl,
  };
}

async function fetchCommonsImage(place: string, suggestedImage?: string) {
  if (suggestedImage) {
    const suggestedUrl = new URL(suggestedImage);
    const filename = decodeURIComponent(suggestedUrl.pathname.split('/').pop() || '');
    if (filename) {
      const params = new URLSearchParams({
        action: 'query',
        titles: `File:${filename}`,
        prop: 'imageinfo',
        iiprop: 'url|mime|extmetadata',
        iiurlwidth: '960',
        format: 'json',
      });
      const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, {
        headers: wikimediaHeaders,
        next: { revalidate: cacheDurationSeconds },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(`Wikimedia image lookup failed (${response.status}).`);
      const data = await response.json() as CommonsResponse;
      const info = Object.values(data.query?.pages || {})[0]?.imageinfo?.[0];
      const image = imageFromInfo(info, filename);
      if (image) return image;
    }
  }

  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: `${place} landscape`,
    gsrnamespace: '6',
    gsrlimit: '8',
    prop: 'imageinfo',
    iiprop: 'url|mime|extmetadata',
    iiurlwidth: '960',
    format: 'json',
  });
  const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, {
    headers: wikimediaHeaders,
    next: { revalidate: cacheDurationSeconds },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Wikimedia image search failed (${response.status}).`);
  const data = await response.json() as CommonsResponse;
  const pages = Object.values(data.query?.pages || {});

  for (const page of pages) {
    const image = imageFromInfo(page.imageinfo?.[0], page.title);
    if (image) return image;
  }

  return null;
}

export async function GET(request: Request) {
  const place = new URL(request.url).searchParams.get('place')?.trim() || '';
  if (!isKnownDestinationName(place)) {
    return NextResponse.json({ error: 'Choose a destination from the list.' }, { status: 400 });
  }

  try {
    const guide = await fetchSummary('en.wikivoyage.org', place);
    const encyclopedia = guide?.extract ? null : await fetchSummary('en.wikipedia.org', place);
    const summary = guide?.extract ? guide : encyclopedia;
    if (!summary?.extract || !summary.content_urls?.desktop?.page) {
      return NextResponse.json({ error: 'No destination guide was found.' }, { status: 404 });
    }

    let image: DestinationContent['image'] = null;
    let imageWarning = '';
    try {
      image = await fetchCommonsImage(place, guide?.originalimage?.source || guide?.thumbnail?.source);
      if (!image) imageWarning = 'No freely licensed photo was found for this destination.';
    } catch {
      imageWarning = 'Destination photo could not be loaded from Wikimedia Commons.';
    }

    return NextResponse.json({
      description: summary.extract,
      textSourceName: guide?.extract ? 'Wikivoyage' : 'Wikipedia',
      textSourceUrl: summary.content_urls.desktop.page,
      image,
      imageWarning,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Destination content is temporarily unavailable.' },
      { status: 502 },
    );
  }
}
