import { GoogleGenAI, Type, Schema } from "@google/genai";
import type { TokenUsage } from "./aiUsage";

const MODEL = "gemini-3.5-flash-lite";
const MAX_TEXT_LENGTH = 100;

export interface GeminiResult {
  status: number;
  body: unknown;
  /** Tokens Gemini reports for the call, counted on the admin site */
  usage?: TokenUsage;
  model?: string;
}

const stadiumSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    id: { type: Type.STRING },
    name: { type: Type.STRING },
    commonName: { type: Type.STRING, nullable: true },
    city: { type: Type.STRING },
    country: { type: Type.STRING },
    capacity: { type: Type.NUMBER },
    homeTeams: {
      type: Type.ARRAY,
      items: { type: Type.STRING }
    },
    coordinates: {
      type: Type.OBJECT,
      properties: {
        lat: { type: Type.NUMBER },
        lng: { type: Type.NUMBER }
      },
      required: ["lat", "lng"]
    }
  },
  required: ["id", "name", "city", "country", "capacity", "homeTeams", "coordinates"]
};

const insightSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    description: {
      type: Type.STRING,
      description: "A short engaging description of the stadium."
    },
    funFact: {
      type: Type.STRING,
      description: "A unique fun fact about the stadium."
    }
  },
  required: ["description", "funFact"]
};

const photoMatchSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    found: { type: Type.BOOLEAN, description: "True only if the photo was clearly taken at or inside a specific football stadium you can name." },
    confidence: { type: Type.STRING, enum: ["high", "medium", "low"] },
    stadium: { ...stadiumSchema, nullable: true },
  },
  required: ["found", "confidence"],
};

const MAX_IMAGE_BASE64 = 400_000;
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const isText = (v: unknown): v is string =>
  typeof v === "string" && v.trim().length > 0 && v.length <= MAX_TEXT_LENGTH;

const isLat = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 90;
const isLng = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 180;

export const buildPrompt = (body: any): { prompt: string; schema: Schema; image?: string } | null => {
  switch (body?.action) {
    case "insights": {
      const { name, city } = body;
      if (!isText(name) || !isText(city)) return null;
      return {
        prompt: `
      Provide a short, engaging description (max 50 words) and one unique, interesting fun fact about the football stadium "${name}" located in ${city}.
      The description should mention its historical significance or atmosphere.
      The fun fact should be surprising.
    `,
        schema: insightSchema
      };
    }
    case "area": {
      const { north, south, east, west } = body.bounds ?? {};
      if (!isLat(north) || !isLat(south) || !isLng(east) || !isLng(west)) return null;
      return {
        prompt: `
      List up to 15 major professional football (soccer) stadiums located STRICTLY within this geographic bounding box:
      North Lat: ${north}, South Lat: ${south}, East Lng: ${east}, West Lng: ${west}.
      
      Focus on top-tier league stadiums, national stadiums, or historically significant grounds.
      Do NOT invent stadiums. If fewer than 15 exist in this exact box, return only the real ones.
      
      Ensure coordinates are as precise as possible.
      The 'id' should be a kebab-case string of the stadium name (e.g., 'camp-nou').
    `,
        schema: { type: Type.ARRAY, items: stadiumSchema }
      };
    }
    case "search": {
      const { query } = body;
      if (!isText(query)) return null;
      return {
        prompt: `
      Find the football stadium matching the search query: "${query}".
      Return full details including precise coordinates.
      If the query is not a real football stadium, return null.
    `,
        schema: stadiumSchema
      };
    }
    case "nearby": {
      const { lat, lng } = body;
      if (!isLat(lat) || !isLng(lng)) return null;
      return {
        prompt: `
      A photo was taken at latitude ${lat}, longitude ${lng}.
      Is there a professional or well-known football (soccer) stadium within about 700 metres of this point?
      If yes, return that stadium with full details and precise coordinates. If not, or if you are unsure, return null.
      Do NOT invent stadiums. The 'id' should be a kebab-case string of the stadium name (e.g., 'camp-nou').
    `,
        schema: { ...stadiumSchema, nullable: true }
      };
    }
    case "photo": {
      const { image, date } = body;
      if (typeof image !== "string" || image.length > MAX_IMAGE_BASE64 || !BASE64_RE.test(image)) return null;
      const when = typeof date === "string" && DATE_RE.test(date) ? ` It was taken on ${date}.` : "";
      return {
        prompt: `
      Look at this photo.${when}
      Was it taken at or inside a specific football (soccer) stadium? Use the stands, roof, pitch, signage, kits and skyline.
      If you can name the stadium, set found to true and return it with full details and precise coordinates,
      and say how confident you are. If it is not a football stadium, or you can't tell which one, set found to false.
      Do NOT guess a stadium from a generic view. The 'id' should be a kebab-case string of the stadium name (e.g., 'camp-nou').
    `,
        schema: photoMatchSchema,
        image
      };
    }
    default:
      return null;
  }
};

/**
 * Runs one of the fixed stadium prompts. The API key never leaves the server,
 * and only these prompts can be triggered through it.
 */
export const handleGeminiRequest = async (apiKey: string | undefined, body: unknown): Promise<GeminiResult> => {
  if (!apiKey) {
    return { status: 503, body: { error: "missing_api_key" } };
  }

  const request = buildPrompt(body);
  if (!request) {
    return { status: 400, body: { error: "invalid_request" } };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: request.image
        ? [{ role: "user", parts: [{ inlineData: { mimeType: "image/jpeg", data: request.image } }, { text: request.prompt }] }]
        : request.prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: request.schema
      }
    });

    const meta = response.usageMetadata;
    const usage: TokenUsage | undefined = meta
      ? { input: meta.promptTokenCount ?? 0, output: (meta.candidatesTokenCount ?? 0) + (meta.thoughtsTokenCount ?? 0) }
      : undefined;
    const text = response.text;
    if (!text) {
      return { status: 502, body: { error: "empty_response" }, usage, model: MODEL };
    }
    return { status: 200, body: JSON.parse(text), usage, model: MODEL };
  } catch (error) {
    console.error("Gemini request failed:", error);
    const status = (error as { status?: number })?.status;
    const message = String((error as Error)?.message ?? "");
    if (status === 401 || status === 403 || (status === 400 && message.includes("API key"))) {
      return { status: 503, body: { error: "invalid_api_key" } };
    }
    if (status === 402) {
      return { status: 503, body: { error: "billing_required" } };
    }
    return { status: 502, body: { error: "upstream_error" } };
  }
};
