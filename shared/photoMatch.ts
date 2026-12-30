import { Coordinates, Stadium } from "../types";
import {
  addLogEntry,
  mergeVisitedStadiums,
  newEntryId,
  toVisitedStadium,
  VisitedStadium,
  VisitEntry,
  VisitPhoto,
  visitsOf,
} from "./visitedStadiums";

/** A photo after reading its metadata, before it is placed at a stadium. */
export interface ImportedPhoto {
  photo: VisitPhoto;
  /** YYYY-MM-DD, local camera date. */
  date?: string;
  coords?: Coordinates;
  /** Set once we know where it was taken. */
  stadiumId?: string;
}

/** Photos are matched to a stadium when taken this close to its centre. */
export const MATCH_RADIUS_M = 700;

export const distanceMeters = (a: Coordinates, b: Coordinates): number => {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

const hasCoords = (s: Stadium) => s.coordinates.lat !== 0 || s.coordinates.lng !== 0;

/** The closest known stadium within the radius, or null. */
export const nearestStadium = (
  coords: Coordinates,
  stadiums: Stadium[],
  radius = MATCH_RADIUS_M
): Stadium | null => {
  let best: Stadium | null = null;
  let bestDistance = radius;
  for (const stadium of stadiums) {
    if (!hasCoords(stadium)) continue;
    const d = distanceMeters(coords, stadium.coordinates);
    if (d <= bestDistance) {
      best = stadium;
      bestDistance = d;
    }
  }
  return best;
};

/** One visit found in the photos: a stadium on a day (or with no date). */
export interface ImportGroup {
  key: string;
  stadiumId: string;
  date?: string;
  photos: VisitPhoto[];
}

/** Photos at the same stadium on the same day are one visit. Photos with no stadium are left out. */
export const groupPhotos = (photos: ImportedPhoto[]): ImportGroup[] => {
  const groups = new Map<string, ImportGroup>();
  for (const item of photos) {
    if (!item.stadiumId) continue;
    const key = `${item.stadiumId}|${item.date ?? "undated"}`;
    const group = groups.get(key) ?? { key, stadiumId: item.stadiumId, date: item.date, photos: [] };
    group.photos.push(item.photo);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
};

/**
 * What adding a group does:
 * - attach: the passport already has a visit on that day, so the photos join it
 * - fill: the stadium has counted visits with no details, so the date goes on one of them
 * - new: one more visit
 */
export type ImportAction =
  | { kind: "attach"; entryId: string }
  | { kind: "fill" }
  | { kind: "new" };

export const defaultAction = (group: ImportGroup, existing: VisitedStadium | undefined): ImportAction => {
  if (!existing) return { kind: "new" };
  const log = existing.log ?? [];
  const sameDay = group.date ? log.find((e) => e.date === group.date) : undefined;
  if (sameDay) return { kind: "attach", entryId: sameDay.id };
  if (!group.date) {
    const undated = log.find((e) => !e.date);
    if (undated) return { kind: "attach", entryId: undated.id };
  }
  return visitsOf(existing) > log.length ? { kind: "fill" } : { kind: "new" };
};

export interface ImportChoice {
  group: ImportGroup;
  action: ImportAction;
}

/** Apply the chosen groups to the passport. Stadiums not yet visited are added. */
export const applyImport = (
  visited: VisitedStadium[],
  choices: ImportChoice[],
  stadiumsById: Map<string, Stadium>
): VisitedStadium[] => {
  let list = visited;
  for (const { group, action } of choices) {
    let entry = list.find((v) => v.id === group.stadiumId);
    const isNewStadium = !entry;
    if (!entry) {
      const stadium = stadiumsById.get(group.stadiumId);
      if (!stadium) continue;
      entry = toVisitedStadium(stadium);
    }

    let next: VisitedStadium;
    if (action.kind === "attach" && entry.log?.some((e) => e.id === action.entryId)) {
      const target = entry.log!.find((e) => e.id === action.entryId)!;
      next = addLogEntry(entry, { ...target, date: target.date ?? group.date, photos: group.photos }, false);
    } else {
      const added: VisitEntry = {
        id: newEntryId(),
        ...(group.date ? { date: group.date } : {}),
        ...(group.photos.length ? { photos: group.photos } : {}),
      };
      // A stadium added right now counts once already, so its first visit is this one
      const asNew = action.kind === "new" && !isNewStadium;
      next = addLogEntry(entry, added, asNew);
    }

    list = isNewStadium
      ? mergeVisitedStadiums(list, [next])
      : list.map((v) => (v.id === next.id ? next : v));
  }
  return list;
};

/** Every photo id kept in a passport, for cleaning up stored images. */
export const photoIdsOf = (visited: VisitedStadium[]): Set<string> =>
  new Set(visited.flatMap((v) => (v.log ?? []).flatMap((e) => (e.photos ?? []).map((p) => p.id))));
