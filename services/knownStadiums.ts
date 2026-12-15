import { Stadium } from "../types";
import { INITIAL_STADIUMS } from "../constants";

const STORAGE_KEY = "stadiumap_known_stadiums";

const isStadium = (value: unknown): value is Stadium => {
  if (!value || typeof value !== "object") return false;
  const s = value as Stadium;
  return (
    typeof s.id === "string" &&
    typeof s.name === "string" &&
    typeof s.city === "string" &&
    typeof s.country === "string" &&
    typeof s.capacity === "number" &&
    Array.isArray(s.homeTeams) &&
    typeof s.coordinates?.lat === "number" &&
    typeof s.coordinates?.lng === "number"
  );
};

/** Loads stadiums seen before (so visited lists still work after a reload). */
export const loadKnownStadiums = (): Stadium[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...INITIAL_STADIUMS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...INITIAL_STADIUMS];
    const known = parsed.filter(isStadium);
    const byId = new Map(INITIAL_STADIUMS.map((s) => [s.id, s]));
    for (const stadium of known) byId.set(stadium.id, { ...byId.get(stadium.id), ...stadium });
    return [...byId.values()];
  } catch {
    return [...INITIAL_STADIUMS];
  }
};

export const rememberStadiums = (stadiums: Stadium[]) => {
  try {
    const byId = new Map(loadKnownStadiums().map((s) => [s.id, s]));
    for (const stadium of stadiums) {
      const previous = byId.get(stadium.id);
      byId.set(stadium.id, {
        ...previous,
        ...stadium,
        imageUrl: stadium.imageUrl || previous?.imageUrl,
      });
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...byId.values()]));
  } catch {
    // ignore quota / private mode
  }
};
