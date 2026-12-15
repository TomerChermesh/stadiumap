interface ReverseBody {
  lat?: unknown;
  lng?: unknown;
}

const isLat = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= -90 && value <= 90;

const isLng = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= -180 && value <= 180;

/** Map Nominatim/ISO names onto the labels Stadiummap already uses for flags. */
const normalizeCountryName = (raw: string): string => {
  const name = raw.trim();
  const key = name.toLowerCase();
  const aliases: Record<string, string> = {
    "united kingdom": "United Kingdom",
    "great britain": "United Kingdom",
    uk: "United Kingdom",
    "united states of america": "United States",
    "united states": "United States",
    usa: "United States",
    "czech republic": "Czechia",
    türkiye: "Turkey",
    "cote d'ivoire": "Ivory Coast",
    "côte d'ivoire": "Ivory Coast",
    "korea, republic of": "South Korea",
    "republic of korea": "South Korea",
    "russian federation": "Russia",
    deutschland: "Germany",
    espana: "Spain",
    españa: "Spain",
    italia: "Italy",
    frankreich: "France",
    frankrijk: "France",
    nederland: "Netherlands",
    belgie: "Belgium",
    belgië: "Belgium",
    osterreich: "Austria",
    österreich: "Austria",
    schweiz: "Switzerland",
    suisse: "Switzerland",
    polska: "Poland",
    brasil: "Brazil",
    méxico: "Mexico",
    mexico: "Mexico",
  };
  return aliases[key] ?? name;
};

/**
 * Reverse-geocode coordinates to a country via OpenStreetMap Nominatim.
 * Used when a visit has lat/lng but no country metadata.
 */
export const handleReverseGeocode = async (
  body: unknown
): Promise<{ body: unknown; status: number }> => {
  const payload = (body && typeof body === "object" ? body : {}) as ReverseBody;
  if (!isLat(payload.lat) || !isLng(payload.lng)) {
    return { body: { error: "invalid_coordinates" }, status: 400 };
  }
  if (payload.lat === 0 && payload.lng === 0) {
    return { body: { country: null }, status: 200 };
  }

  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("lat", String(payload.lat));
  url.searchParams.set("lon", String(payload.lng));
  url.searchParams.set("format", "json");
  url.searchParams.set("zoom", "3");
  url.searchParams.set("addressdetails", "1");

  const response = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
      "Accept-Language": "en",
      "User-Agent": "Stadiummap/1.0 (https://stadiumap.pages.dev; stadium visits)",
    },
  });

  if (!response.ok) {
    return { body: { country: null }, status: 200 };
  }

  const data = (await response.json()) as {
    address?: { country?: string; country_code?: string };
  };
  const raw = data.address?.country?.trim();
  if (!raw) return { body: { country: null }, status: 200 };

  return { body: { country: normalizeCountryName(raw) }, status: 200 };
};
