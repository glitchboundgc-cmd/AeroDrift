export type DestinationOption = {
  id: string;
  name: string;
  destination: string;
  type: string;
  country: string;
};

export type DestinationPhoto = {
  url: string;
  alt: string;
  title: string;
  attribution: string;
  sourceUrl: string;
  destination: string;
};

export class DestinationSearchError extends Error {
  readonly provider: "Photon" | "Wikimedia Commons";
  readonly status: number;

  constructor(provider: "Photon" | "Wikimedia Commons", status: number, message: string) {
    super(message);
    this.name = "DestinationSearchError";
    this.provider = provider;
    this.status = status;
  }
}

const locationTypes = new Set(["city", "country", "county", "district", "locality", "state", "town", "village"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanText(value: unknown, maxLength: number) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function htmlToText(value: unknown, maxLength: number) {
  if (typeof value !== "string") return "";
  return cleanText(
    value
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&quot;/gi, "\"")
      .replace(/&#39;|&#x27;/gi, "'"),
    maxLength,
  );
}

function safeHttpsUrl(value: unknown, host: string) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === host ? url.toString() : null;
  } catch {
    return null;
  }
}

export async function searchDestinationOptions(query: string): Promise<DestinationOption[]> {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "8");
  url.searchParams.set("lang", "en");

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: "application/geo+json",
        "User-Agent": "AeroDrift itinerary destination search",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new DestinationSearchError("Photon", 502, "Destination search is temporarily unavailable.");
  }

  if (!response.ok) {
    throw new DestinationSearchError(
      "Photon",
      response.status === 429 ? 503 : 502,
      "Destination search is temporarily unavailable.",
    );
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new DestinationSearchError("Photon", 502, "Destination search returned an unreadable response.");
  }

  if (!isRecord(data) || !Array.isArray(data.features)) {
    throw new DestinationSearchError("Photon", 502, "Destination search returned an invalid response.");
  }

  const seen = new Set<string>();
  return data.features.flatMap((feature): DestinationOption[] => {
    if (!isRecord(feature) || !isRecord(feature.properties)) return [];
    const properties = feature.properties;
    const type = cleanText(properties.type, 32).toLowerCase();
    if (!locationTypes.has(type)) return [];

    const name = cleanText(properties.name || properties.city || properties.country, 100);
    if (!name) return [];

    const country = cleanText(properties.country, 80);
    const adminArea = cleanText(properties.state || properties.county || properties.district, 80);
    const components = type === "country" ? [name] : [name, adminArea, country];
    const destination = [...new Set(components.filter(Boolean))].join(", ").slice(0, 100);
    const uniqueKey = destination.toLowerCase();
    if (!destination || seen.has(uniqueKey)) return [];
    seen.add(uniqueKey);

    const osmId = typeof properties.osm_id === "number"
      ? String(properties.osm_id)
      : cleanText(properties.osm_id, 40);
    const osmType = cleanText(properties.osm_type, 16);
    return [{
      id: `${osmType}:${osmId || uniqueKey}`,
      name,
      destination,
      type,
      country,
    }];
  }).slice(0, 5);
}

export async function searchDestinationPhoto(destination: string): Promise<DestinationPhoto | null> {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("generator", "search");
  url.searchParams.set("gsrsearch", `${destination} scenery filetype:bitmap`);
  url.searchParams.set("gsrnamespace", "6");
  url.searchParams.set("gsrlimit", "1");
  url.searchParams.set("prop", "imageinfo");
  url.searchParams.set("iiprop", "url|extmetadata");
  url.searchParams.set("iiurlwidth", "900");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "AeroDrift itinerary destination photo preview",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new DestinationSearchError("Wikimedia Commons", 502, "The destination photo preview is unavailable.");
  }

  if (!response.ok) {
    throw new DestinationSearchError(
      "Wikimedia Commons",
      response.status === 429 ? 503 : 502,
      "The destination photo preview is unavailable.",
    );
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new DestinationSearchError("Wikimedia Commons", 502, "The destination photo response was unreadable.");
  }

  if (!isRecord(data) || !isRecord(data.query) || !isRecord(data.query.pages)) {
    return null;
  }

  const page = Object.values(data.query.pages).find(isRecord);
  if (!page || typeof page.title !== "string" || !Array.isArray(page.imageinfo)) return null;

  const imageInfo = page.imageinfo.find(isRecord);
  if (!imageInfo || !isRecord(imageInfo.extmetadata)) return null;
  const urlValue = safeHttpsUrl(imageInfo.thumburl, "thumb.wikimedia.org");
  const sourceUrl = safeHttpsUrl(imageInfo.descriptionurl, "commons.wikimedia.org");
  const metadata = imageInfo.extmetadata;
  const artist = isRecord(metadata.Artist) ? htmlToText(metadata.Artist.value, 120) : "";
  const license = isRecord(metadata.LicenseShortName) ? htmlToText(metadata.LicenseShortName.value, 60) : "";

  if (!urlValue || !sourceUrl || !license) return null;

  return {
    url: urlValue,
    alt: `${destination} scenery, via Wikimedia Commons.`,
    title: cleanText(page.title, 160).replace(/^File:/, ""),
    attribution: `${artist || "Wikimedia Commons contributor"} · ${license}`,
    sourceUrl,
    destination,
  };
}
