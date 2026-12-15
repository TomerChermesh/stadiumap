import { neon } from "@neondatabase/serverless";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { Env } from "./env";
import { clearSessionCookie, createSessionCookie, readSession } from "./session";

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

const MAX_VISITED = 5000;
const MAX_ID_LENGTH = 120;

interface UserRow {
  google_sub: string;
  email: string | null;
  name: string | null;
  picture: string | null;
  visited: string[];
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  Response.json(body, { status, headers });

const publicUser = (row: UserRow) => ({
  name: row.name || row.email || "Google user",
  email: row.email,
  picture: row.picture,
});

/** Only keeps https avatar URLs served by Google. */
const parsePicture = (value: unknown): string | null => {
  if (typeof value !== "string" || value.length > 2000) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.endsWith(".googleusercontent.com") ? url.href : null;
  } catch {
    return null;
  }
};

/** Returns a clean, de-duplicated list of stadium ids, or null if the input isn't one. */
const parseVisited = (value: unknown): string[] | null => {
  if (!Array.isArray(value) || value.length > MAX_VISITED) return null;
  if (!value.every((id) => typeof id === "string" && id.length > 0 && id.length <= MAX_ID_LENGTH)) return null;
  return [...new Set(value as string[])];
};

const isConfigured = (env: Env): env is Required<Pick<Env, "DATABASE_URL" | "SESSION_SECRET" | "GOOGLE_CLIENT_ID">> & Env =>
  Boolean(env.DATABASE_URL && env.SESSION_SECRET && env.GOOGLE_CLIENT_ID);

export const getConfig = (env: Env): Response =>
  json({ googleClientId: isConfigured(env) ? env.GOOGLE_CLIENT_ID : null });

export const getMe = async (request: Request, env: Env): Promise<Response> => {
  if (!isConfigured(env)) return json({ user: null });
  const session = await readSession(request, env.SESSION_SECRET);
  if (!session) return json({ user: null });

  const sql = neon(env.DATABASE_URL);
  const rows = (await sql`SELECT google_sub, email, name, picture, visited FROM users WHERE google_sub = ${session.sub}`) as UserRow[];
  if (rows.length === 0) return json({ user: null }, 200, { "Set-Cookie": clearSessionCookie() });
  return json({ user: publicUser(rows[0]), visited: rows[0].visited });
};

/**
 * Verifies a Google ID token, creates the user on first sign-in, and merges the visits
 * the browser already had into the account.
 */
export const signInWithGoogle = async (body: any, env: Env): Promise<Response> => {
  if (!isConfigured(env)) return json({ error: "accounts_not_configured" }, 503);

  const localVisited = parseVisited(body?.localVisited ?? []);
  if (typeof body?.credential !== "string" || !localVisited) {
    return json({ error: "invalid_request" }, 400);
  }

  let sub: string, email: string | null, name: string | null, picture: string | null;
  try {
    const { payload } = await jwtVerify(body.credential, googleKeys, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: env.GOOGLE_CLIENT_ID,
    });
    if (typeof payload.sub !== "string") throw new Error("missing sub");
    sub = payload.sub;
    email = typeof payload.email === "string" ? payload.email : null;
    name = typeof payload.name === "string" ? payload.name : null;
    picture = parsePicture(payload.picture);
  } catch {
    return json({ error: "invalid_credential" }, 401);
  }

  const sql = neon(env.DATABASE_URL);
  const existing = (await sql`SELECT visited FROM users WHERE google_sub = ${sub}`) as Pick<UserRow, "visited">[];
  const visited = [...new Set([...(existing[0]?.visited ?? []), ...localVisited])].slice(0, MAX_VISITED);

  const rows = (await sql`
    INSERT INTO users (google_sub, email, name, picture, visited)
    VALUES (${sub}, ${email}, ${name}, ${picture}, ${JSON.stringify(visited)}::jsonb)
    ON CONFLICT (google_sub) DO UPDATE
      SET email = EXCLUDED.email, name = EXCLUDED.name, picture = EXCLUDED.picture,
          visited = EXCLUDED.visited, updated_at = now()
    RETURNING google_sub, email, name, picture, visited
  `) as UserRow[];

  return json(
    { user: publicUser(rows[0]), visited: rows[0].visited },
    200,
    { "Set-Cookie": await createSessionCookie(sub, env.SESSION_SECRET) }
  );
};

export const signOut = (): Response => json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie() });

export const saveVisits = async (request: Request, body: any, env: Env): Promise<Response> => {
  if (!isConfigured(env)) return json({ error: "accounts_not_configured" }, 503);
  const session = await readSession(request, env.SESSION_SECRET);
  if (!session) return json({ error: "not_signed_in" }, 401);

  const visited = parseVisited(body?.visited);
  if (!visited) return json({ error: "invalid_request" }, 400);

  const sql = neon(env.DATABASE_URL);
  const rows = (await sql`
    UPDATE users SET visited = ${JSON.stringify(visited)}::jsonb, updated_at = now()
    WHERE google_sub = ${session.sub}
    RETURNING visited
  `) as Pick<UserRow, "visited">[];
  if (rows.length === 0) return json({ error: "not_signed_in" }, 401, { "Set-Cookie": clearSessionCookie() });
  return json({ visited: rows[0].visited });
};
