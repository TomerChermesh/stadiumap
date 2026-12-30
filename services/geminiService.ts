import { AIInsight, Stadium } from "../types";

export class GeminiApiError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

const UNAVAILABLE_CODES = ["missing_api_key", "invalid_api_key", "billing_required"];

/** True when the AI can't work at all until the server's Gemini key or billing is fixed. */
export const isAiUnavailable = (error: unknown): boolean =>
  error instanceof GeminiApiError && UNAVAILABLE_CODES.includes(error.code);

const callGemini = async <T>(payload: object): Promise<T> => {
  const response = await fetch("/api/gemini", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new GeminiApiError(data?.error ?? `http_${response.status}`);
  }
  return data as T;
};

/**
 * Fetches rich descriptions and fun facts about a stadium using Gemini.
 */
export const fetchStadiumInsights = async (stadium: Stadium): Promise<AIInsight> => {
  try {
    return await callGemini<AIInsight>({ action: "insights", name: stadium.name, city: stadium.city });
  } catch (error) {
    if (isAiUnavailable(error)) {
      return {
        description: "AI insights are unavailable: check the Gemini API key and billing.",
        funFact: "Set a valid API_KEY on the server to see AI insights."
      };
    }
    console.error("Error fetching stadium insights:", error);
    return {
      description: "A legendary football ground.",
      funFact: "Home to amazing matches throughout history."
    };
  }
};

/**
 * Fetches a list of stadiums within a specific geographic bounding box.
 * Throws when the AI is unavailable, so the UI doesn't present a failed scan as an empty area.
 */
export const fetchStadiumsInArea = async (bounds: { north: number, south: number, east: number, west: number }): Promise<Stadium[]> => {
  try {
    const stadiums = await callGemini<Stadium[]>({ action: "area", bounds });
    return Array.isArray(stadiums) ? stadiums : [];
  } catch (error) {
    if (isAiUnavailable(error)) throw error;
    console.error("Error scanning area for stadiums:", error);
    return [];
  }
};

/**
 * Search for a specific stadium by name if it's missing from the map.
 * Throws when the AI is unavailable, so the UI doesn't report "not found".
 */
export const searchSingleStadium = async (query: string): Promise<Stadium | null> => {
  try {
    const stadium = await callGemini<Stadium | null>({ action: "search", query });

    // Basic validation to ensure it's not a hallucination of an empty object
    if (!stadium?.name || !stadium.coordinates) return null;

    return stadium;
  } catch (error) {
    if (isAiUnavailable(error)) throw error;
    console.error("Error searching for stadium:", error);
    return null;
  }
};

export interface PhotoStadiumMatch {
  stadium: Stadium;
  confidence: "high" | "medium" | "low";
}

const looksLikeStadium = (s: Stadium | null | undefined): s is Stadium =>
  Boolean(s?.name && s.coordinates && typeof s.coordinates.lat === "number" && typeof s.coordinates.lng === "number");

/** A stadium close to where a photo was taken, when it isn't on our map yet. */
export const findStadiumNear = async (lat: number, lng: number): Promise<Stadium | null> => {
  try {
    const stadium = await callGemini<Stadium | null>({ action: "nearby", lat, lng });
    return looksLikeStadium(stadium) ? stadium : null;
  } catch (error) {
    if (isAiUnavailable(error)) throw error;
    return null;
  }
};

/** Asks the AI which stadium a photo shows. `image` is a base64 JPEG. */
export const recognizeStadiumPhoto = async (image: string, date?: string): Promise<PhotoStadiumMatch | null> => {
  try {
    const result = await callGemini<{ found: boolean; confidence: PhotoStadiumMatch["confidence"]; stadium?: Stadium | null }>({
      action: "photo",
      image,
      date,
    });
    if (!result?.found || !looksLikeStadium(result.stadium) || result.confidence === "low") return null;
    return { stadium: result.stadium, confidence: result.confidence };
  } catch (error) {
    if (isAiUnavailable(error)) throw error;
    return null;
  }
};
