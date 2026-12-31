import { Env } from "./env";
import { handleGeminiRequest } from "./gemini";
import { recordAiUsage } from "./aiUsage";
import { handleFeedback } from "./feedback";
import { deleteAccount, getConfig, getMe, saveVisits, signInWithGoogle, signOut } from "./account";
import { handleReverseGeocode } from "./reverseGeocode";
import { handleStadiumImageRequest } from "./stadiumImage";
import { handlePhotos } from "./photos";

const readJson = async (request: Request): Promise<unknown> => {
  try {
    return await request.json();
  } catch {
    return null;
  }
};

/** Handles every /api/* request, both in Cloudflare Pages Functions and in the Vite dev server. */
export const handleApi = async (request: Request, env: Env): Promise<Response> => {
  const { pathname } = new URL(request.url);
  const route = `${request.method} ${pathname}`;

  // Requiring a JSON body on writes blocks cross-site form posts riding on the session cookie.
  // Photo uploads send image/jpeg, which a cross-site form can't send either.
  const contentType = request.headers.get("Content-Type") ?? "";
  const isPhotoUpload = request.method === "PUT" && pathname.startsWith("/api/photos/") && contentType === "image/jpeg";
  if (request.method !== "GET" && !isPhotoUpload && !contentType.startsWith("application/json")) {
    return Response.json({ error: "json_required" }, { status: 415 });
  }

  try {
    if (pathname.startsWith("/api/photos/")) return await handlePhotos(request, pathname, env);
    switch (route) {
      case "POST /api/gemini": {
        const result = await handleGeminiRequest(env.API_KEY, await readJson(request));
        await recordAiUsage(env.AI_USAGE, result.model ?? "gemini", result.usage);
        return Response.json(result.body, { status: result.status });
      }
      case "GET /api/config":
        return getConfig(env);
      case "GET /api/me":
        return await getMe(request, env);
      case "POST /api/auth/google":
        return await signInWithGoogle(await readJson(request), env);
      case "POST /api/auth/logout":
        return signOut();
      case "DELETE /api/account":
        return await deleteAccount(request, env);
      case "PUT /api/visits":
        return await saveVisits(request, await readJson(request), env);
      case "POST /api/stadium-image": {
        const result = await handleStadiumImageRequest(await readJson(request));
        return Response.json(result.body, { status: result.status });
      }
      case "POST /api/feedback":
        return await handleFeedback(request, await readJson(request), env);
      case "POST /api/reverse-geocode": {
        const result = await handleReverseGeocode(await readJson(request));
        return Response.json(result.body, { status: result.status });
      }
      default:
        return Response.json({ error: "not_found" }, { status: 404 });
    }
  } catch (error) {
    console.error(`API error on ${route}:`, error);
    return Response.json({ error: "server_error" }, { status: 500 });
  }
};
