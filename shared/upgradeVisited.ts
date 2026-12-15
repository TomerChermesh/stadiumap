import { Stadium } from "../types";
import { STADIUM_CATALOG } from "./stadiumCatalog";
import {
  hydrateVisitedStadiums,
  parseVisitedStadiums,
  VisitedStadium,
} from "./visitedStadiums";

const fingerprint = (list: VisitedStadium[]) =>
  list
    .map(
      (s) =>
        `${s.id}|${s.country}|${s.city}|${s.name}|${s.coordinates.lat},${s.coordinates.lng}|${s.capacity}`
    )
    .sort()
    .join(";");

/** True when the stored JSON still looks like legacy id strings (or incomplete stubs). */
export const visitedNeedsUpgrade = (value: unknown): boolean => {
  if (!Array.isArray(value) || value.length === 0) return false;
  if (value.some((item) => typeof item === "string")) return true;
  const parsed = parseVisitedStadiums(value);
  if (!parsed) return false;
  const hydrated = hydrateVisitedStadiums(parsed, STADIUM_CATALOG);
  return fingerprint(hydrated) !== fingerprint(parsed);
};

/**
 * Turn legacy id lists / incomplete stubs into full stadium snapshots using the catalog.
 * Returns null when the input isn't a valid visited payload.
 */
export const upgradeVisitedPayload = (
  value: unknown,
  extraKnown: Stadium[] = []
): VisitedStadium[] | null => {
  const parsed = parseVisitedStadiums(value);
  if (!parsed) return null;
  return hydrateVisitedStadiums(parsed, [...STADIUM_CATALOG, ...extraKnown]);
};

export const visitedUpgradeFingerprint = fingerprint;
