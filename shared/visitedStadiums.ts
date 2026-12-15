import { Stadium } from "../types";

/** Compact stadium record stored with a visit (id alone is not enough for country stats). */
export type VisitedStadium = Pick<
  Stadium,
  "id" | "name" | "city" | "country" | "capacity" | "homeTeams" | "coordinates"
> & {
  commonName?: string;
  imageUrl?: string;
};

const MAX_VISITED = 5000;
const MAX_TEXT = 120;

const isLat = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= -90 && value <= 90;

const isLng = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= -180 && value <= 180;

const cleanText = (value: unknown, fallback = ""): string => {
  if (typeof value !== "string") return fallback;
  const text = value.trim().slice(0, MAX_TEXT);
  return text || fallback;
};

export const toVisitedStadium = (stadium: Stadium): VisitedStadium => ({
  id: stadium.id,
  name: stadium.name,
  commonName: stadium.commonName,
  city: stadium.city,
  country: stadium.country || "Unknown",
  capacity: stadium.capacity,
  homeTeams: stadium.homeTeams,
  coordinates: stadium.coordinates,
  imageUrl: stadium.imageUrl,
});

/** Placeholder when we only have an id from an old save. */
export const stubFromVisitedId = (id: string): VisitedStadium => ({
  id,
  name: id
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ") || id,
  city: "Unknown",
  country: "Unknown",
  capacity: 0,
  homeTeams: [],
  coordinates: { lat: 0, lng: 0 },
});

export const visitedStadiumToStadium = (visited: VisitedStadium): Stadium => ({
  ...visited,
  capacity: visited.capacity || 0,
  homeTeams: visited.homeTeams?.length ? visited.homeTeams : [],
  country: visited.country || "Unknown",
  city: visited.city || "Unknown",
});

const isRicher = (candidate: VisitedStadium, current: VisitedStadium): boolean => {
  const candidateScore =
    (candidate.country !== "Unknown" ? 2 : 0) +
    (candidate.capacity > 0 ? 1 : 0) +
    (candidate.coordinates.lat !== 0 || candidate.coordinates.lng !== 0 ? 1 : 0);
  const currentScore =
    (current.country !== "Unknown" ? 2 : 0) +
    (current.capacity > 0 ? 1 : 0) +
    (current.coordinates.lat !== 0 || current.coordinates.lng !== 0 ? 1 : 0);
  return candidateScore >= currentScore;
};

const parseOne = (value: unknown): VisitedStadium | null => {
  if (typeof value === "string") {
    const id = value.trim().slice(0, MAX_TEXT);
    return id ? stubFromVisitedId(id) : null;
  }
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = cleanText(row.id);
  if (!id) return null;

  const lat = (row.coordinates as { lat?: unknown } | undefined)?.lat;
  const lng = (row.coordinates as { lng?: unknown } | undefined)?.lng;
  const hasCoords = isLat(lat) && isLng(lng);

  return {
    id,
    name: cleanText(row.name, stubFromVisitedId(id).name),
    commonName: cleanText(row.commonName) || undefined,
    city: cleanText(row.city, "Unknown"),
    country: cleanText(row.country, "Unknown"),
    capacity: typeof row.capacity === "number" && Number.isFinite(row.capacity) ? row.capacity : 0,
    homeTeams: Array.isArray(row.homeTeams)
      ? row.homeTeams.filter((team): team is string => typeof team === "string").slice(0, 20)
      : [],
    coordinates: hasCoords ? { lat, lng } : { lat: 0, lng: 0 },
    imageUrl: typeof row.imageUrl === "string" ? row.imageUrl : undefined,
  };
};

/** Accepts legacy id strings or full stadium snapshots. */
export const parseVisitedStadiums = (value: unknown): VisitedStadium[] | null => {
  if (!Array.isArray(value) || value.length > MAX_VISITED) return null;
  const byId = new Map<string, VisitedStadium>();

  for (const item of value) {
    const parsed = parseOne(item);
    if (!parsed) return null;
    const previous = byId.get(parsed.id);
    if (!previous || isRicher(parsed, previous)) byId.set(parsed.id, parsed);
  }

  return [...byId.values()].slice(0, MAX_VISITED);
};

/** Upgrade stubs using stadiums we already know about. */
export const hydrateVisitedStadiums = (
  visited: VisitedStadium[],
  known: Stadium[]
): VisitedStadium[] => {
  const byId = new Map(known.map((stadium) => [stadium.id, stadium]));
  return visited.map((entry) => {
    const knownStadium = byId.get(entry.id);
    if (!knownStadium) return entry;
    if (entry.country !== "Unknown" && (entry.coordinates.lat !== 0 || entry.coordinates.lng !== 0)) {
      return {
        ...toVisitedStadium(knownStadium),
        imageUrl: entry.imageUrl || knownStadium.imageUrl,
      };
    }
    return toVisitedStadium(knownStadium);
  });
};

export const mergeVisitedStadiums = (
  ...lists: VisitedStadium[][]
): VisitedStadium[] => {
  const byId = new Map<string, VisitedStadium>();
  for (const list of lists) {
    for (const stadium of list) {
      const previous = byId.get(stadium.id);
      if (!previous || isRicher(stadium, previous)) byId.set(stadium.id, stadium);
    }
  }
  return [...byId.values()].slice(0, MAX_VISITED);
};

export const visitedIdsOf = (visited: VisitedStadium[]): string[] => visited.map((stadium) => stadium.id);
