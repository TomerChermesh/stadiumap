import { Stadium } from "../types";

/** Compact stadium record stored with a visit (id alone is not enough for country stats). */
export type VisitedStadium = Pick<
  Stadium,
  "id" | "name" | "city" | "country" | "capacity" | "homeTeams" | "coordinates"
> & {
  commonName?: string;
  imageUrl?: string;
  /** How many times the user has been; missing means once. Never fewer than the log. */
  visits?: number;
  /** Visits we know more about: a date, the match, photos. Some visits may have no entry. */
  log?: VisitEntry[];
};

/** A photo kept for a visit. The image itself lives in the browser (and in the cloud for accounts). */
export interface VisitPhoto {
  id: string;
  width: number;
  height: number;
  /** When the photo was taken, local camera time (YYYY-MM-DDTHH:mm), if known. */
  takenAt?: string;
  /** Stored in the account's cloud storage, not only in this browser. */
  cloud?: boolean;
}

export interface VisitEntry {
  id: string;
  /** YYYY-MM-DD */
  date?: string;
  /** Free text, e.g. "Maccabi Haifa 2-1 Hapoel Tel Aviv". */
  match?: string;
  photos?: VisitPhoto[];
}

export const MAX_VISITS = 999;
export const MAX_PHOTOS_PER_VISIT = 60;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TAKEN_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const ID_RE = /^[A-Za-z0-9_-]{6,40}$/;

export const visitsOf = (entry: Pick<VisitedStadium, "visits" | "log">): number => {
  const counted =
    typeof entry.visits === "number" && entry.visits >= 1 ? Math.min(MAX_VISITS, Math.floor(entry.visits)) : 1;
  return Math.max(counted, Math.min(MAX_VISITS, entry.log?.length ?? 0));
};

const withVisits = <T extends VisitedStadium>(entry: T, visits: number): T => {
  const floor = Math.max(1, entry.log?.length ?? 0);
  const clamped = Math.max(floor, Math.min(MAX_VISITS, Math.floor(visits)));
  const next = { ...entry };
  if (clamped > 1) next.visits = clamped;
  else delete next.visits;
  return next;
};

/** Fewest visits the stepper may show: every visit with a date or photos stays counted. */
export const minVisitsOf = (entry: Pick<VisitedStadium, "log">): number => Math.max(1, entry.log?.length ?? 0);

const parsePhoto = (value: unknown): VisitPhoto | null => {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || !ID_RE.test(row.id)) return null;
  const width = typeof row.width === "number" && row.width > 0 && row.width < 20000 ? Math.round(row.width) : 0;
  const height = typeof row.height === "number" && row.height > 0 && row.height < 20000 ? Math.round(row.height) : 0;
  if (!width || !height) return null;
  return {
    id: row.id,
    width,
    height,
    ...(typeof row.takenAt === "string" && TAKEN_RE.test(row.takenAt) ? { takenAt: row.takenAt } : {}),
    ...(row.cloud === true ? { cloud: true } : {}),
  };
};

const parseEntry = (value: unknown): VisitEntry | null => {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || !ID_RE.test(row.id)) return null;
  const photos = Array.isArray(row.photos)
    ? row.photos.map(parsePhoto).filter((p): p is VisitPhoto => p !== null).slice(0, MAX_PHOTOS_PER_VISIT)
    : [];
  const match = cleanText(row.match);
  return {
    id: row.id,
    ...(typeof row.date === "string" && DATE_RE.test(row.date) ? { date: row.date } : {}),
    ...(match ? { match } : {}),
    ...(photos.length ? { photos } : {}),
  };
};

const parseLog = (value: unknown): VisitEntry[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const log = value.map(parseEntry).filter((e): e is VisitEntry => e !== null).slice(0, MAX_VISITS);
  return log.length ? sortLog(log) : undefined;
};

/** Newest first; visits without a date go last. */
export const sortLog = (log: VisitEntry[]): VisitEntry[] =>
  [...log].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));

const mergePhotos = (a: VisitPhoto[] = [], b: VisitPhoto[] = []): VisitPhoto[] => {
  const byId = new Map<string, VisitPhoto>();
  for (const photo of [...a, ...b]) {
    const previous = byId.get(photo.id);
    byId.set(photo.id, previous ? { ...previous, ...photo, cloud: previous.cloud || photo.cloud || undefined } : photo);
  }
  return [...byId.values()]
    .map((p) => (p.cloud ? p : (({ cloud, ...rest }) => rest)(p)))
    .sort((x, y) => (x.takenAt ?? "").localeCompare(y.takenAt ?? ""))
    .slice(0, MAX_PHOTOS_PER_VISIT);
};

/** Union of two logs by entry id; the same visit keeps the photos of both copies. */
export const mergeLogs = (a: VisitEntry[] = [], b: VisitEntry[] = []): VisitEntry[] | undefined => {
  const byId = new Map<string, VisitEntry>();
  for (const entry of [...a, ...b]) {
    const previous = byId.get(entry.id);
    if (!previous) {
      byId.set(entry.id, entry);
      continue;
    }
    const photos = mergePhotos(previous.photos, entry.photos);
    byId.set(entry.id, {
      id: entry.id,
      ...((entry.date ?? previous.date) ? { date: entry.date ?? previous.date } : {}),
      ...((entry.match ?? previous.match) ? { match: entry.match ?? previous.match } : {}),
      ...(photos.length ? { photos } : {}),
    });
  }
  const merged = [...byId.values()].slice(0, MAX_VISITS);
  return merged.length ? sortLog(merged) : undefined;
};

const withLog = <T extends VisitedStadium>(entry: T, log: VisitEntry[] | undefined): T => {
  const next = { ...entry };
  if (log?.length) next.log = sortLog(log);
  else delete next.log;
  return next;
};

/** Replace one visit's details (date, match, photos). */
export const updateLogEntry = (entry: VisitedStadium, updated: VisitEntry): VisitedStadium =>
  withLog(entry, (entry.log ?? []).map((e) => (e.id === updated.id ? updated : e)));

/** Forget a visit's details. With `uncount`, the visit itself goes too. */
export const removeLogEntry = (entry: VisitedStadium, id: string, uncount: boolean): VisitedStadium => {
  const total = visitsOf(entry);
  const next = withLog(entry, (entry.log ?? []).filter((e) => e.id !== id));
  return withVisits(next, uncount ? total - 1 : total);
};

/** Add details as a new visit (count +1), or as details of a visit already counted. */
export const addLogEntry = (entry: VisitedStadium, added: VisitEntry, asNewVisit: boolean): VisitedStadium => {
  const total = visitsOf(entry);
  const next = withLog(entry, mergeLogs(entry.log, [added]));
  return withVisits(next, asNewVisit ? total + 1 : Math.max(total, next.log?.length ?? 0));
};

export const newEntryId = (): string => {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("") + Date.now().toString(36).slice(-4);
};

export const setVisits = (entry: VisitedStadium, visits: number): VisitedStadium =>
  withVisits(entry, visits);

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

/** Keep the fuller snapshot, but never lose visits recorded on either copy. */
const pickRicher = (candidate: VisitedStadium, previous: VisitedStadium | undefined): VisitedStadium => {
  if (!previous) return candidate;
  const base = isRicher(candidate, previous) ? candidate : previous;
  const merged = withLog(base, mergeLogs(previous.log, candidate.log));
  return withVisits(merged, Math.max(visitsOf(candidate), visitsOf(previous), merged.log?.length ?? 0));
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
  const log = parseLog(row.log);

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
    ...(typeof row.visits === "number" && Number.isFinite(row.visits) && row.visits > 1
      ? { visits: Math.min(MAX_VISITS, Math.floor(row.visits)) }
      : {}),
    ...(log ? { log } : {}),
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
    byId.set(parsed.id, pickRicher(parsed, previous));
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
      return withVisits(
        withLog({ ...toVisitedStadium(knownStadium), imageUrl: entry.imageUrl || knownStadium.imageUrl }, entry.log),
        visitsOf(entry)
      );
    }
    return withVisits(withLog(toVisitedStadium(knownStadium), entry.log), visitsOf(entry));
  });
};

export const mergeVisitedStadiums = (
  ...lists: VisitedStadium[][]
): VisitedStadium[] => {
  const byId = new Map<string, VisitedStadium>();
  for (const list of lists) {
    for (const stadium of list) {
      byId.set(stadium.id, pickRicher(stadium, byId.get(stadium.id)));
    }
  }
  return [...byId.values()].slice(0, MAX_VISITED);
};

export const visitedIdsOf = (visited: VisitedStadium[]): string[] => visited.map((stadium) => stadium.id);
