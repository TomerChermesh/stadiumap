import { Coordinates } from "../types";
import { countryFlagCode } from "./countryFlags";

export type Continent =
  | "Europe"
  | "South America"
  | "North America"
  | "Africa"
  | "Asia"
  | "Oceania"
  | "Other";

/** Display order in the passport. */
export const CONTINENT_ORDER: Continent[] = [
  "Europe",
  "South America",
  "North America",
  "Africa",
  "Asia",
  "Oceania",
  "Other",
];

/** Geographic continents. Turkey, Russia, Cyprus and the Caucasus count as Europe. */
const CODES_BY_CONTINENT: Record<Exclude<Continent, "Other">, string[]> = {
  Europe: [
    "gb", "gb-eng", "gb-sct", "gb-wls", "gb-nir", "es", "de", "it", "fr", "pt", "nl", "be",
    "ch", "at", "pl", "cz", "hr", "rs", "gr", "tr", "ru", "ua", "se", "no", "dk", "fi", "ie",
    "hu", "ro", "bg", "sk", "si", "ba", "al", "mk", "is", "lu", "mc", "sm", "va", "ad", "mt",
    "cy", "ge", "am", "az", "kz",
  ],
  "South America": ["br", "ar", "uy", "cl", "co", "pe", "ec", "py", "bo", "ve"],
  "North America": ["mx", "us", "ca", "cr", "pa", "hn", "sv", "gt", "jm", "tt"],
  Africa: ["za", "eg", "ma", "ng", "gh", "sn", "tn", "dz", "cm", "ci", "ke"],
  Asia: [
    "jp", "kr", "cn", "qa", "sa", "ae", "il", "in", "id", "th", "vn", "hk", "sg", "uz", "ir",
    "iq", "jo", "lb",
  ],
  Oceania: ["au", "nz"],
};

const CONTINENT_BY_CODE = new Map<string, Continent>(
  Object.entries(CODES_BY_CONTINENT).flatMap(([continent, codes]) =>
    codes.map((code) => [code, continent as Continent] as const)
  )
);

/** Rough fallback for countries the flag table doesn't know yet. */
const continentFromCoords = ({ lat, lng }: Coordinates): Continent => {
  if (lat === 0 && lng === 0) return "Other";
  if (lat < -10 && lng > 110) return "Oceania";
  if (lng < -30) return lat < 12 ? "South America" : "North America";
  if (lat > 35 && lng < 40) return "Europe";
  if (lat < 37 && lng < 52 && !(lat > 12 && lng > 34)) return "Africa";
  return "Asia";
};

export const continentOf = (country: string, coordinates?: Coordinates): Continent => {
  const code = countryFlagCode(country);
  const known = code ? CONTINENT_BY_CODE.get(code) : undefined;
  if (known) return known;
  return coordinates ? continentFromCoords(coordinates) : "Other";
};

/** Two- or three-letter label for stamps, e.g. "ESP" style without needing ISO-3 data. */
export const countryShortCode = (country: string): string => {
  const code = countryFlagCode(country);
  if (code) return code.replace("gb-", "").toUpperCase();
  const letters = country.replace(/[^A-Za-z]/g, "");
  return (letters.slice(0, 3) || "???").toUpperCase();
};
