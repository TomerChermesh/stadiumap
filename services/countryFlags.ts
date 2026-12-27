/** ISO / regional codes for flagcdn.com (w20 / w40). */
const COUNTRY_FLAG_CODES: Record<string, string> = {
  england: "gb-eng",
  scotland: "gb-sct",
  wales: "gb-wls",
  "northern ireland": "gb-nir",
  "united kingdom": "gb",
  uk: "gb",
  "great britain": "gb",
  spain: "es",
  germany: "de",
  italy: "it",
  france: "fr",
  portugal: "pt",
  netherlands: "nl",
  belgium: "be",
  switzerland: "ch",
  austria: "at",
  poland: "pl",
  "czech republic": "cz",
  czechia: "cz",
  croatia: "hr",
  serbia: "rs",
  greece: "gr",
  turkey: "tr",
  "türkiye": "tr",
  russia: "ru",
  ukraine: "ua",
  sweden: "se",
  norway: "no",
  denmark: "dk",
  finland: "fi",
  ireland: "ie",
  "republic of ireland": "ie",
  brazil: "br",
  argentina: "ar",
  uruguay: "uy",
  chile: "cl",
  colombia: "co",
  mexico: "mx",
  "united states": "us",
  usa: "us",
  "united states of america": "us",
  canada: "ca",
  japan: "jp",
  "south korea": "kr",
  korea: "kr",
  china: "cn",
  australia: "au",
  "new zealand": "nz",
  "south africa": "za",
  egypt: "eg",
  morocco: "ma",
  nigeria: "ng",
  ghana: "gh",
  senegal: "sn",
  qatar: "qa",
  "saudi arabia": "sa",
  "united arab emirates": "ae",
  uae: "ae",
  israel: "il",
  india: "in",
  indonesia: "id",
  thailand: "th",
  vietnam: "vn",
  "hong kong": "hk",
  singapore: "sg",
  hungary: "hu",
  romania: "ro",
  bulgaria: "bg",
  slovakia: "sk",
  slovenia: "si",
  bosnia: "ba",
  "bosnia and herzegovina": "ba",
  albania: "al",
  "north macedonia": "mk",
  macedonia: "mk",
  iceland: "is",
  luxembourg: "lu",
  monaco: "mc",
  "san marino": "sm",
  "vatican city": "va",
  andorra: "ad",
  malta: "mt",
  cyprus: "cy",
  georgia: "ge",
  armenia: "am",
  azerbaijan: "az",
  kazakhstan: "kz",
  uzbekistan: "uz",
  iran: "ir",
  iraq: "iq",
  jordan: "jo",
  lebanon: "lb",
  tunisia: "tn",
  algeria: "dz",
  cameroon: "cm",
  "ivory coast": "ci",
  "côte d'ivoire": "ci",
  "cote d'ivoire": "ci",
  kenya: "ke",
  peru: "pe",
  ecuador: "ec",
  paraguay: "py",
  bolivia: "bo",
  venezuela: "ve",
  "costa rica": "cr",
  panama: "pa",
  honduras: "hn",
  "el salvador": "sv",
  guatemala: "gt",
  jamaica: "jm",
  "trinidad and tobago": "tt",
};

/** Other spellings Gemini or OpenStreetMap return. */
const ALIASES: Record<string, string> = {
  usa: "us",
  "united states of america": "us",
  america: "us",
  "south korea": "kr",
  "korea republic": "kr",
  "republic of korea": "kr",
  "korea, republic of": "kr",
  "north korea": "kp",
  "russian federation": "ru",
  "dr congo": "cd",
  "democratic republic of the congo": "cd",
  "republic of the congo": "cg",
  "ivory coast": "ci",
  "côte d’ivoire": "ci",
  "cape verde": "cv",
  "bosnia": "ba",
  "bosnia and herzegovina": "ba",
  "north macedonia": "mk",
  macedonia: "mk",
  kosovo: "xk",
  "the netherlands": "nl",
  holland: "nl",
  "uae": "ae",
  "united arab emirates": "ae",
  "saudi arabia": "sa",
  iran: "ir",
  syria: "sy",
  palestine: "ps",
  vietnam: "vn",
  laos: "la",
  burma: "mm",
  eswatini: "sz",
  swaziland: "sz",
  "east timor": "tl",
  taiwan: "tw",
  "hong kong": "hk",
  macau: "mo",
  moldova: "md",
  "vatican city": "va",
};

let namesFromIntl: Map<string, string> | null = null;

/** English country names for every ISO region, built once from the browser's own data. */
const intlNames = (): Map<string, string> => {
  if (namesFromIntl) return namesFromIntl;
  namesFromIntl = new Map();
  try {
    const display = new Intl.DisplayNames(["en"], { type: "region" });
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    for (const a of letters) {
      for (const b of letters) {
        const code = a + b;
        const name = display.of(code);
        if (name && name !== code) namesFromIntl.set(name.toLowerCase(), code.toLowerCase());
      }
    }
  } catch {
    // Older browsers: the hand-written table still covers the common countries
  }
  return namesFromIntl;
};

export const countryFlagCode = (country: string): string | null => {
  const key = country.trim().toLowerCase();
  if (!key || key === "unknown") return null;
  return COUNTRY_FLAG_CODES[key] ?? ALIASES[key] ?? intlNames().get(key) ?? null;
};

/** Small PNG flag URL, or null when the country isn't mapped. */
export const countryFlagUrl = (country: string, width: 20 | 40 = 40): string | null => {
  const code = countryFlagCode(country);
  return code ? `https://flagcdn.com/w${width}/${code}.png` : null;
};
