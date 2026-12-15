import { Stadium } from "../types";
import { STADIUM_CATALOG } from "../shared/stadiumCatalog";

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
    if (!raw) return [...STADIUM_CATALOG];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...STADIUM_CATALOG];
    const known = parsed.filter(isStadium);
    const byId = new Map(STADIUM_CATALOG.map((s) => [s.id, s]));
    for (const stadium of known) byId.set(stadium.id, { ...byId.get(stadium.id), ...stadium });
    return [...byId.values()];
  } catch {
    return [...STADIUM_CATALOG];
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
