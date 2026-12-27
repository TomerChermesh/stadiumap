import { Stadium } from "../types";
import { VisitedStadium } from "../shared/visitedStadiums";

const EARTH_M = 6371e3;

const toRad = (deg: number) => (deg * Math.PI) / 180;

export const distanceMeters = (
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number => {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return EARTH_M * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export const hasRealCoords = (coords: { lat: number; lng: number } | undefined): boolean =>
  Boolean(
    coords &&
      Number.isFinite(coords.lat) &&
      Number.isFinite(coords.lng) &&
      !(coords.lat === 0 && coords.lng === 0)
  );

/** Pick a country from the nearest known stadium within maxKm (uses lat/lng when metadata is missing). */
export const countryFromNearestStadium = (
  lat: number,
  lng: number,
  stadiums: Stadium[],
  maxKm = 120
): string | null => {
  let best: { country: string; meters: number } | null = null;
  const maxMeters = maxKm * 1000;

  for (const stadium of stadiums) {
    const country = stadium.country?.trim();
    if (!country || country === "Unknown") continue;
    if (!hasRealCoords(stadium.coordinates)) continue;
    const meters = distanceMeters(lat, lng, stadium.coordinates.lat, stadium.coordinates.lng);
    if (meters > maxMeters) continue;
    if (!best || meters < best.meters) best = { country, meters };
  }

  return best?.country ?? null;
};

/** Ask the server to reverse-geocode lat/lng into a country name. */
export const reverseGeocodeCountry = async (
  lat: number,
  lng: number
): Promise<string | null> => {
  try {
    const response = await fetch("/api/reverse-geocode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lat, lng }),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { country?: string | null };
    const country = typeof data.country === "string" ? data.country.trim() : "";
    return country && country !== "Unknown" ? country : null;
  } catch {
    return null;
  }
};

/**
 * Fill in Unknown countries: nearest known stadium first, then reverse-geocode for leftovers with real coords.
 */
export const enrichVisitedCountries = async (
  visited: VisitedStadium[],
  known: Stadium[]
): Promise<VisitedStadium[]> => {
  const next = visited.map((entry) => {
    if (entry.country && entry.country !== "Unknown") return entry;
    if (!hasRealCoords(entry.coordinates)) return entry;
    const nearby = countryFromNearestStadium(
      entry.coordinates.lat,
      entry.coordinates.lng,
      known
    );
    return nearby ? { ...entry, country: nearby } : entry;
  });

  const stillUnknown = next.filter(
    (entry) =>
      (!entry.country || entry.country === "Unknown") && hasRealCoords(entry.coordinates)
  );

  if (stillUnknown.length === 0) return next;

  const byId = new Map(next.map((entry) => [entry.id, entry]));
  // Nominatim asks for ~1 req/sec — keep the batch small
  for (const entry of stillUnknown.slice(0, 15)) {
    const country = await reverseGeocodeCountry(entry.coordinates.lat, entry.coordinates.lng);
    if (country) byId.set(entry.id, { ...entry, country });
    await new Promise((resolve) => setTimeout(resolve, 1100));
  }

  return [...byId.values()];
};

/**
 * Old saves can hold only an id: no country and no coordinates. Look those stadiums up by name
 * (the same AI search the search box uses) so every stamp lands in a real country and continent.
 */
export const locateVisitedByName = async (
  visited: VisitedStadium[],
  search: (query: string) => Promise<Stadium | null>
): Promise<VisitedStadium[]> => {
  const missing = visited.filter(
    (entry) => (!entry.country || entry.country === "Unknown") && !hasRealCoords(entry.coordinates)
  );
  if (missing.length === 0) return visited;

  const byId = new Map(visited.map((entry) => [entry.id, entry]));
  for (const entry of missing.slice(0, 8)) {
    try {
      const found = await search(entry.name);
      if (!found || !hasRealCoords(found.coordinates)) continue;
      byId.set(entry.id, {
        ...entry,
        city: entry.city && entry.city !== "Unknown" ? entry.city : found.city || entry.city,
        country: found.country && found.country !== "Unknown" ? found.country : entry.country,
        coordinates: found.coordinates,
        capacity: entry.capacity || found.capacity || 0,
      });
    } catch {
      // AI unavailable: try again on the next load
      break;
    }
  }
  return [...byId.values()];
};
