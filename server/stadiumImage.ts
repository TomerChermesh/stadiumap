const USER_AGENT = "Stadiumap/1.0 (https://github.com/TomerChermesh/stadiumap; stadium photos via Wikipedia)";
const MAX_NAME = 120;

export interface StadiumImageRequest {
  name?: string;
  commonName?: string;
  city?: string;
  lat?: number;
  lng?: number;
}

export interface StadiumImageResult {
  status: number;
  body: { imageUrl: string; source: "wikipedia" | "satellite" };
}

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const cleanText = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length > 0 && text.length <= MAX_NAME ? text : null;
};

/** Satellite snapshot centered on the stadium, used when Wikipedia has no photo. */
export const satelliteImageUrl = (lat: number, lng: number): string => {
  const d = 0.008;
  const bbox = `${lng - d},${lat - d},${lng + d},${lat + d}`;
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${bbox}&bboxSR=4326&imageSR=4326&size=800,400&format=jpg&f=image`;
};

const stripWikiUrl = (url: string): string => {
  try {
    const parsed = new URL(url);
    parsed.search = "";
    return parsed.href;
  } catch {
    return url;
  }
};

/** Wikimedia only generates some widths; probe a few and keep the first that exists. */
const pickWikiThumb = async (url: string): Promise<string> => {
  const clean = stripWikiUrl(url);
  const candidates = [1280, 960, 640]
    .map((size) => clean.replace(/\/\d+px-/, `/${size}px-`))
    .filter((candidate, index, list) => candidate !== clean && list.indexOf(candidate) === index);

  for (const candidate of candidates) {
    try {
      const head = await fetch(candidate, { method: "HEAD", headers: { "User-Agent": USER_AGENT } });
      if (head.ok) return candidate;
    } catch {
      // try the next size
    }
  }
  return clean;
};

const wikiSummaryImage = async (title: string): Promise<string | null> => {
  const path = encodeURIComponent(title.trim().replace(/ /g, "_"));
  const response = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${path}`, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
  });
  if (!response.ok) return null;
  const data = (await response.json()) as {
    type?: string;
    originalimage?: { source?: string };
    thumbnail?: { source?: string };
  };
  if (data.type === "disambiguation") return null;
  const source = data.thumbnail?.source || data.originalimage?.source;
  return source ? pickWikiThumb(source) : null;
};

const wikiSearchTitle = async (query: string): Promise<string | null> => {
  const url = new URL("https://en.wikipedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("list", "search");
  url.searchParams.set("srsearch", query);
  url.searchParams.set("srlimit", "1");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");

  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { query?: { search?: { title: string }[] } };
  return data.query?.search?.[0]?.title ?? null;
};

/**
 * Resolves a real photo of the stadium: Wikipedia first, then a satellite view of its coordinates.
 */
export const handleStadiumImageRequest = async (body: unknown): Promise<StadiumImageResult> => {
  const request = (body ?? {}) as StadiumImageRequest;
  const name = cleanText(request.name);
  const commonName = cleanText(request.commonName);
  const city = cleanText(request.city);
  const lat = isFiniteNumber(request.lat) ? request.lat : null;
  const lng = isFiniteNumber(request.lng) ? request.lng : null;

  if (!name || lat === null || lng === null || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { status: 400, body: { imageUrl: "", source: "satellite" } };
  }

  const candidates = [
    commonName,
    name,
    city ? `${commonName || name} ${city}` : null,
    `${name} stadium`,
  ].filter((value, index, list): value is string => Boolean(value) && list.indexOf(value) === index);

  try {
    for (const title of candidates) {
      const direct = await wikiSummaryImage(title);
      if (direct) return { status: 200, body: { imageUrl: direct, source: "wikipedia" } };
    }

    const searchQuery = `${commonName || name} ${city || ""} stadium`.trim();
    const foundTitle = await wikiSearchTitle(searchQuery);
    if (foundTitle) {
      const fromSearch = await wikiSummaryImage(foundTitle);
      if (fromSearch) return { status: 200, body: { imageUrl: fromSearch, source: "wikipedia" } };
    }
  } catch (error) {
    console.error("Wikipedia stadium image lookup failed:", error);
  }

  return { status: 200, body: { imageUrl: satelliteImageUrl(lat, lng), source: "satellite" } };
};
