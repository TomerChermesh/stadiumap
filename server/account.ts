import { neon } from "@neondatabase/serverless";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { upgradeVisitedPayload, visitedNeedsUpgrade } from "../shared/upgradeVisited";
import {
  mergeVisitedStadiums,
  parseVisitedStadiums,
  VisitedStadium,
} from "../shared/visitedStadiums";
import { Env } from "./env";
import { clearSessionCookie, createSessionCookie, readSession } from "./session";
import { deleteAllPhotos, photosEnabled } from "./photos";

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

interface UserRow {
  google_sub: string;
  email: string | null;
  name: string | null;
  picture: string | null;
  visited: unknown;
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

const visitedFromRow = (value: unknown): VisitedStadium[] => parseVisitedStadiums(value) ?? [];

/** Upgrade legacy id-only visits and persist when the row improved. */
const resolveVisited = async (
  databaseUrl: string,
  googleSub: string,
  raw: unknown
): Promise<VisitedStadium[]> => {
  const upgraded = upgradeVisitedPayload(raw) ?? [];
  if (visitedNeedsUpgrade(raw)) {
    const sql = neon(databaseUrl);
    await sql`
      UPDATE users
      SET visited = ${JSON.stringify(upgraded)}::jsonb, updated_at = now()
      WHERE google_sub = ${googleSub}
    `;
  }
  return upgraded;
};

const isConfigured = (env: Env): env is Required<Pick<Env, "DATABASE_URL" | "SESSION_SECRET" | "GOOGLE_CLIENT_ID">> & Env =>
  Boolean(env.DATABASE_URL && env.SESSION_SECRET && env.GOOGLE_CLIENT_ID);

export const getConfig = (env: Env): Response =>
  json({ googleClientId: isConfigured(env) ? env.GOOGLE_CLIENT_ID : null, cloudPhotos: photosEnabled(env) });

export const getMe = async (request: Request, env: Env): Promise<Response> => {
  if (!isConfigured(env)) return json({ user: null });
  const session = await readSession(request, env.SESSION_SECRET);
  if (!session) return json({ user: null });

  const sql = neon(env.DATABASE_URL);
  const rows = (await sql`SELECT google_sub, email, name, picture, visited FROM users WHERE google_sub = ${session.sub}`) as UserRow[];
  if (rows.length === 0) return json({ user: null }, 200, { "Set-Cookie": clearSessionCookie() });

  const visited = await resolveVisited(env.DATABASE_URL, rows[0].google_sub, rows[0].visited);
  return json({ user: publicUser(rows[0]), visited });
};

/**
 * Verifies a Google ID token, creates the user on first sign-in, and merges the visits
 * the browser already had into the account.
 */
export const signInWithGoogle = async (body: any, env: Env): Promise<Response> => {
  if (!isConfigured(env)) return json({ error: "accounts_not_configured" }, 503);

  const localVisited = upgradeVisitedPayload(body?.localVisited ?? []);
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
  const existingUpgraded = upgradeVisitedPayload(existing[0]?.visited ?? []) ?? [];
  const visited = mergeVisitedStadiums(existingUpgraded, localVisited);

  const rows = (await sql`
    INSERT INTO users (google_sub, email, name, picture, visited)
    VALUES (${sub}, ${email}, ${name}, ${picture}, ${JSON.stringify(visited)}::jsonb)
    ON CONFLICT (google_sub) DO UPDATE
      SET email = EXCLUDED.email, name = EXCLUDED.name, picture = EXCLUDED.picture,
          visited = EXCLUDED.visited, updated_at = now()
    RETURNING google_sub, email, name, picture, visited
  `) as UserRow[];

  return json(
    { user: publicUser(rows[0]), visited: visitedFromRow(rows[0].visited) },
    200,
    { "Set-Cookie": await createSessionCookie(sub, env.SESSION_SECRET) }
  );
};

/** Deletes the signed-in account and its stadiums, then signs out. */
export const deleteAccount = async (request: Request, env: Env): Promise<Response> => {
  if (!isConfigured(env)) return json({ error: "accounts_not_configured" }, 503);
  const session = await readSession(request, env.SESSION_SECRET);
  if (!session) return json({ error: "not_signed_in" }, 401);

  const sql = neon(env.DATABASE_URL);
  await sql`DELETE FROM users WHERE google_sub = ${session.sub}`;
  await deleteAllPhotos(env, session.sub);
  return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie() });
};

export const signOut = (): Response => json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie() });

export const saveVisits = async (request: Request, body: any, env: Env): Promise<Response> => {
  if (!isConfigured(env)) return json({ error: "accounts_not_configured" }, 503);
  const session = await readSession(request, env.SESSION_SECRET);
  if (!session) return json({ error: "not_signed_in" }, 401);

  const visited = upgradeVisitedPayload(body?.visited) ?? parseVisitedStadiums(body?.visited);
  if (!visited) return json({ error: "invalid_request" }, 400);

  const sql = neon(env.DATABASE_URL);
  const rows = (await sql`
    UPDATE users SET visited = ${JSON.stringify(visited)}::jsonb, updated_at = now()
    WHERE google_sub = ${session.sub}
    RETURNING visited
  `) as Pick<UserRow, "visited">[];
  if (rows.length === 0) return json({ error: "not_signed_in" }, 401, { "Set-Cookie": clearSessionCookie() });
  return json({ visited: visitedFromRow(rows[0].visited) });
};
