export const SITE_URL = "https://stadiumap.tomerchermesh.com";

export interface ShareStats {
  stadiums: number;
  countries: number;
  /** Total visits, or null when visit counts are turned off. */
  visits: number | null;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The message a friend receives, without the link (share targets add it themselves). */
export const shareMessage = ({ stadiums, countries, visits }: ShareStats): string => {
  if (stadiums === 0) {
    return "I'm keeping a passport of the football stadiums I've been to. Start yours on Stadiumap:";
  }
  const where = countries > 0 ? ` in ${plural(countries, "country", "countries")}` : "";
  const repeat = visits !== null && visits > stadiums ? `, ${plural(visits, "visit", "visits")} in all` : "";
  return `I've been to ${plural(stadiums, "football stadium", "football stadiums")}${where}${repeat}. Map the grounds you've been to on Stadiumap:`;
};

export const shareText = (stats: ShareStats) => `${shareMessage(stats)} ${SITE_URL}`;

export const whatsappUrl = (stats: ShareStats) =>
  `https://wa.me/?text=${encodeURIComponent(shareText(stats))}`;

export const telegramUrl = (stats: ShareStats) =>
  `https://t.me/share/url?url=${encodeURIComponent(SITE_URL)}&text=${encodeURIComponent(shareMessage(stats))}`;

/**
 * Opens the phone's own share sheet when there is one. Returns false when the browser has none,
 * so the caller can show its own options.
 */
export const shareNatively = async (stats: ShareStats): Promise<boolean> => {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") return false;
  try {
    await navigator.share({ title: "Stadiumap", text: shareMessage(stats), url: SITE_URL });
  } catch (error) {
    // Closing the sheet counts as done; anything else falls back to our own options
    if ((error as DOMException)?.name !== "AbortError") return false;
  }
  return true;
};
