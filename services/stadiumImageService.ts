import { Stadium } from "../types";

const cache = new Map<string, string>();

const isUsableImageUrl = (url: string | undefined): url is string => {
  if (!url) return false;
  return !url.includes("picsum.photos") && !url.includes("example.com") && /^https:\/\//i.test(url);
};

/**
 * Resolves a real stadium photo (Wikipedia, or satellite fallback) and caches it for the session.
 */
export const resolveStadiumImage = async (stadium: Stadium): Promise<string> => {
  if (isUsableImageUrl(stadium.imageUrl)) return stadium.imageUrl;
  const cached = cache.get(stadium.id);
  if (cached) return cached;

  const response = await fetch("/api/stadium-image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: stadium.name,
      commonName: stadium.commonName,
      city: stadium.city,
      lat: stadium.coordinates.lat,
      lng: stadium.coordinates.lng,
    }),
  });
  const data = await response.json().catch(() => null);
  const imageUrl = typeof data?.imageUrl === "string" ? data.imageUrl : "";
  if (!imageUrl) throw new Error("image_unavailable");
  cache.set(stadium.id, imageUrl);
  return imageUrl;
};
