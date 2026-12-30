import { Env, PhotoBucket } from "./env";
import { readSession } from "./session";

const ID_RE = /^[A-Za-z0-9_-]{6,40}$/;
const SIZES = { full: 2_500_000, thumb: 400_000 } as const;
type Size = keyof typeof SIZES;

const json = (body: unknown, status = 200): Response => Response.json(body, { status });

/** True when signed-in users can keep their photos in the cloud. */
export const photosEnabled = (env: Env): boolean =>
  Boolean(env.PHOTOS && env.DATABASE_URL && env.SESSION_SECRET && env.GOOGLE_CLIENT_ID);

const keyOf = (sub: string, id: string, size: Size) => `u/${sub}/${id}/${size}`;

/** The first bytes of every JPEG. Only JPEGs we made in the browser are accepted. */
const isJpeg = (bytes: Uint8Array) => bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

/**
 * /api/photos/:id/:size  GET  -> the image (owner only)
 * /api/photos/:id/:size  PUT  -> store a JPEG
 * /api/photos/:id        DELETE -> remove both sizes
 */
export const handlePhotos = async (request: Request, pathname: string, env: Env): Promise<Response> => {
  if (!photosEnabled(env)) return json({ error: "photos_not_configured" }, 503);
  const bucket = env.PHOTOS as PhotoBucket;
  const session = await readSession(request, env.SESSION_SECRET!);
  if (!session) return json({ error: "not_signed_in" }, 401);

  const [, , , id, size, ...rest] = pathname.split("/");
  if (!id || !ID_RE.test(id) || rest.length) return json({ error: "not_found" }, 404);

  if (request.method === "DELETE" && !size) {
    await bucket.delete([keyOf(session.sub, id, "full"), keyOf(session.sub, id, "thumb")]);
    return json({ ok: true });
  }

  if (size !== "full" && size !== "thumb") return json({ error: "not_found" }, 404);
  const key = keyOf(session.sub, id, size);

  if (request.method === "GET") {
    const object = await bucket.get(key);
    if (!object) return json({ error: "not_found" }, 404);
    return new Response(object.body, {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  if (request.method === "PUT") {
    const declared = Number(request.headers.get("Content-Length") ?? "0");
    if (declared > SIZES[size]) return json({ error: "too_large" }, 413);
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.length === 0 || bytes.length > SIZES[size]) return json({ error: "too_large" }, 413);
    if (!isJpeg(bytes)) return json({ error: "not_a_jpeg" }, 415);
    await bucket.put(key, bytes, { httpMetadata: { contentType: "image/jpeg" } });
    return json({ ok: true });
  }

  return json({ error: "not_found" }, 404);
};

/** Removes every photo the user stored, when the account is deleted. */
export const deleteAllPhotos = async (env: Env, sub: string): Promise<void> => {
  if (!env.PHOTOS) return;
  let cursor: string | undefined;
  do {
    const page = await env.PHOTOS.list({ prefix: `u/${sub}/`, cursor });
    if (page.objects.length) await env.PHOTOS.delete(page.objects.map((o) => o.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
};
