import { Coordinates } from "../types";
import { countryFlagCode } from "./countryFlags";

export type Continent =
  | "Europe"
  | "South America"
  | "North America"
  | "Africa"
  | "Asia"
  | "Oceania";

/** Display order in the passport. */
export const CONTINENT_ORDER: Continent[] = [
  "Europe",
  "South America",
  "North America",
  "Africa",
  "Asia",
  "Oceania",
];

/**
 * Every ISO 3166-1 country, by geographic continent.
 * Turkey, Russia, Cyprus, Kazakhstan and the Caucasus count as Europe; Israel and the Gulf as Asia;
 * Central America and the Caribbean as North America.
 */
const CODES_BY_CONTINENT: Record<Continent, string> = {
  Europe:
    "gb gb-eng gb-sct gb-wls gb-nir es de it fr pt nl be ch at pl cz hr rs gr tr ru ua se no dk fi ie hu ro bg sk si ba al mk is lu mc sm va ad mt cy ge am az kz by md me xk lt lv ee li fo gi im je gg ax sj",
  "South America": "br ar uy cl co pe ec py bo ve gy sr gf fk",
  "North America":
    "mx us ca cr pa hn sv gt ni bz cu jm ht do pr tt bs bb lc vc gd ag dm kn aw cw sx bq bm ky tc vg vi ai ms gl pm mf bl gp mq",
  Africa:
    "za eg ma ng gh sn tn dz cm ci ke ly sd ss et er dj so ug rw bi tz mz mw zm zw bw na ls sz mg mu sc km cv st gq ga cg cd ao cf td ne ml bf gn gw sl lr tg bj mr eh re yt sh",
  Asia:
    "jp kr kp cn tw hk mo mn qa sa ae il ps in id th vn sg my ph kh la mm bd lk np bt mv pk af ir iq jo lb sy kw bh om ye uz tm tj kg bn tl",
  Oceania: "au nz pg fj sb vu nc pf ws to ki tv nr fm mh pw gu mp as ck nu",
};

const CONTINENT_BY_CODE = new Map<string, Continent>(
  (Object.entries(CODES_BY_CONTINENT) as [Continent, string][]).flatMap(([continent, codes]) =>
    codes.split(" ").map((code) => [code, continent] as const)
  )
);

/** All codes we know a continent for; used to build English country names. */
export const KNOWN_COUNTRY_CODES = [...CONTINENT_BY_CODE.keys()];

const hasRealCoords = (c?: Coordinates): c is Coordinates =>
  Boolean(c && Number.isFinite(c.lat) && Number.isFinite(c.lng) && !(c.lat === 0 && c.lng === 0));

/** Rough fallback until a country is resolved from the coordinates. */
const continentFromCoords = ({ lat, lng }: Coordinates): Continent => {
  if (lng > 110 && lat < -10) return "Oceania";
  if (lng > 140 && lat < 25) return "Oceania";
  if (lng < -30) return lat < 13 && !(lat > 7 && lng < -77) ? "South America" : "North America";
  if (lat > 36 && lng < 45) return "Europe";
  if (lat > 50 && lng < 60) return "Europe";
  if (lat < 37 && lng < 52 && !(lat > 12 && lng > 34)) return "Africa";
  return "Asia";
};

/** The continent for a stadium, or null when neither the country nor coordinates are known. */
export const continentOf = (country: string, coordinates?: Coordinates): Continent | null => {
  const code = countryFlagCode(country);
  const known = code ? CONTINENT_BY_CODE.get(code) : undefined;
  if (known) return known;
  return hasRealCoords(coordinates) ? continentFromCoords(coordinates) : null;
};

/** Short country label for stamps, e.g. "ENG", "ES". */
export const countryShortCode = (country: string): string => {
  if (!country.trim() || country.trim().toLowerCase() === "unknown") return "";
  const code = countryFlagCode(country);
  if (code) return code.replace("gb-", "").toUpperCase();
  const letters = country.replace(/[^A-Za-z]/g, "");
  return (letters.slice(0, 3) || "—").toUpperCase();
};
