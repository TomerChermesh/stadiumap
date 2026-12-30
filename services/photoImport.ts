import { Stadium } from "../types";
import { ImportedPhoto, nearestStadium } from "../shared/photoMatch";
import { newEntryId } from "../shared/visitedStadiums";
import { photoForAi, readPhotoMeta, resizePhoto } from "./photoFiles";
import { deleteLocalPhoto, saveLocalPhoto } from "./photoStore";
import { findStadiumNear, isAiUnavailable, recognizeStadiumPhoto } from "./geminiService";

export type PlaceSource = "location" | "ai" | "chosen";

export interface PlacedPhoto extends ImportedPhoto {
  source?: PlaceSource;
}

export interface ImportProgress {
  stage: "reading" | "placing";
  done: number;
  total: number;
}

export interface ImportResult {
  photos: PlacedPhoto[];
  /** Stadiums the AI found that weren't on the map yet */
  discovered: Stadium[];
  /** Files the browser couldn't open (e.g. HEIC outside Safari) */
  unreadable: number;
  /** How many photos had a location in their metadata */
  withLocation: number;
  aiUnavailable: boolean;
}

export const MAX_PHOTOS_PER_IMPORT = 120;
const MAX_AI_CALLS = 24;
/** Unplaced photos from one day: ask about at most this many before giving up on the day. */
const TRIES_PER_DAY = 3;

const slug = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

/** Reuse a stadium we already know when the AI returns one by another id. */
const settle = (found: Stadium, known: Stadium[]): Stadium => {
  const near = nearestStadium(found.coordinates, known, 400);
  if (near) return near;
  const byName = known.find((s) => slug(s.name) === slug(found.name) || s.id === found.id);
  return byName ?? { ...found, id: found.id || slug(found.name) };
};

/**
 * Reads, shrinks and stores each photo, then works out where it was taken:
 * 1. its location, against stadiums on the map
 * 2. its location, asking the AI about stadiums not on the map
 * 3. no location: the AI looks at the photo itself
 * With `stadiumId`, every photo goes to that stadium and only the dates are read.
 */
export const importPhotos = async (
  files: File[],
  known: Stadium[],
  onProgress: (progress: ImportProgress) => void,
  stadiumId?: string
): Promise<ImportResult> => {
  const list = files.slice(0, MAX_PHOTOS_PER_IMPORT);
  const photos: PlacedPhoto[] = [];
  const fullById = new Map<string, Blob>();
  let unreadable = 0;

  for (let i = 0; i < list.length; i++) {
    onProgress({ stage: "reading", done: i, total: list.length });
    const file = list[i];
    try {
      const [meta, resized] = await Promise.all([readPhotoMeta(file), resizePhoto(file)]);
      const id = newEntryId();
      await saveLocalPhoto(id, resized.full, resized.thumb);
      fullById.set(id, resized.full);
      photos.push({
        photo: { id, width: resized.width, height: resized.height, ...(meta.takenAt ? { takenAt: meta.takenAt } : {}) },
        date: meta.date,
        coords: meta.coords,
        ...(stadiumId ? { stadiumId, source: "chosen" as const } : {}),
      });
    } catch {
      unreadable++;
    }
  }

  const result: ImportResult = {
    photos,
    discovered: [],
    unreadable,
    withLocation: photos.filter((p) => p.coords).length,
    aiUnavailable: false,
  };
  if (stadiumId) return result;

  const pool = [...known];
  const remember = (stadium: Stadium) => {
    const settled = settle(stadium, pool);
    if (!pool.some((s) => s.id === settled.id)) {
      pool.push(settled);
      result.discovered.push(settled);
    }
    return settled;
  };

  // 1. Location against stadiums we know
  for (const item of photos) {
    if (!item.coords) continue;
    const near = nearestStadium(item.coords, pool);
    if (near) {
      item.stadiumId = near.id;
      item.source = "location";
    }
  }

  let aiCalls = 0;
  const pending = photos.filter((p) => !p.stadiumId);
  const total = pending.length;
  let done = 0;
  const tick = () => onProgress({ stage: "placing", done: ++done, total });
  onProgress({ stage: "placing", done: 0, total });

  try {
    // 2. Location, stadium not on the map: one question per spot (~100 m)
    const askedSpots = new Map<string, Stadium | null>();
    for (const item of pending.filter((p) => p.coords)) {
      const spot = `${item.coords!.lat.toFixed(3)},${item.coords!.lng.toFixed(3)}`;
      if (!askedSpots.has(spot)) {
        const again = nearestStadium(item.coords!, pool);
        if (again) askedSpots.set(spot, again);
        else if (aiCalls < MAX_AI_CALLS) {
          aiCalls++;
          const found = await findStadiumNear(item.coords!.lat, item.coords!.lng);
          askedSpots.set(spot, found ? remember(found) : null);
        }
      }
      const stadium = askedSpots.get(spot);
      if (stadium) {
        item.stadiumId = stadium.id;
        item.source = "location";
      }
      tick();
    }

    // 3. No location: show the AI a few photos from each day; the day's other photos follow the answer
    const byDay = new Map<string, PlacedPhoto[]>();
    pending
      .filter((p) => !p.coords)
      .forEach((p, i) => {
        const day = p.date ?? `undated-${i}`;
        byDay.set(day, [...(byDay.get(day) ?? []), p]);
      });
    for (const [day, items] of byDay) {
      let found: Stadium | null = null;
      for (const item of items.slice(0, TRIES_PER_DAY)) {
        if (aiCalls >= MAX_AI_CALLS) break;
        aiCalls++;
        const image = await photoForAi(fullById.get(item.photo.id)!);
        const match = await recognizeStadiumPhoto(image, day.startsWith("undated") ? undefined : day);
        if (match) {
          found = remember(match.stadium);
          break;
        }
      }
      for (const item of items) {
        if (found) {
          item.stadiumId = found.id;
          item.source = "ai";
        }
        tick();
      }
    }
  } catch (error) {
    if (!isAiUnavailable(error)) throw error;
    result.aiUnavailable = true;
  }

  return result;
};

/** Deletes stored photos that the user chose not to keep. */
export const discardPhotos = (ids: string[]) => Promise.all(ids.map((id) => deleteLocalPhoto(id)));
