import { neon } from "@neondatabase/serverless";
import { Env } from "./env";

export const MAX_MESSAGE = 1000;
export const PER_DAY = 10;

const json = (body: unknown, status = 200): Response => Response.json(body, { status });

export interface FeedbackInput {
  message: string;
  stadium: string | null;
}

/** Checks the request body. Returns null for an empty note, "bot" when the hidden field was filled in. */
export const parseFeedback = (body: unknown): FeedbackInput | "bot" | null => {
  const b = (body ?? {}) as { message?: unknown; stadium?: unknown; website?: unknown };
  if (typeof b.website === "string" && b.website.trim()) return "bot";
  const message = typeof b.message === "string" ? b.message.trim().slice(0, MAX_MESSAGE) : "";
  if (!message) return null;
  const stadium = typeof b.stadium === "string" && b.stadium.trim() ? b.stadium.trim().slice(0, 200) : null;
  return { message, stadium };
};

const sha256 = async (text: string) => {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
};

/**
 * Stores a short note in the `feedback` table (created on first use). No name or contact details are kept:
 * a salted hash of the IP and the day only limits each device to a few notes a day.
 */
export const handleFeedback = async (request: Request, body: unknown, env: Env): Promise<Response> => {
  const input = parseFeedback(body);
  // Bots fill the hidden field; pretend it worked
  if (input === "bot") return json({ ok: true });
  if (!input) return json({ error: "empty" }, 400);
  if (!env.DATABASE_URL) return json({ error: "unavailable" }, 503);

  const sql = neon(env.DATABASE_URL);
  await sql`
    CREATE TABLE IF NOT EXISTS feedback (
      id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      created_at timestamptz NOT NULL DEFAULT now(),
      message    text NOT NULL,
      stadium    text,
      sender     text NOT NULL
    )
  `;

  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const day = new Date().toISOString().slice(0, 10);
  const sender = await sha256(`${ip}|${day}|${env.SESSION_SECRET ?? "stadiumap"}`);

  const [recent] = await sql`
    SELECT count(*)::int AS n FROM feedback WHERE sender = ${sender} AND created_at > now() - interval '1 day'
  `;
  if ((recent?.n ?? 0) >= PER_DAY) return json({ error: "too_many" }, 429);

  await sql`INSERT INTO feedback (message, stadium, sender) VALUES (${input.message}, ${input.stadium}, ${sender})`;
  // The row in Neon is the record; the email is a heads-up, so a failed send doesn't fail the note
  await notify(env, input).catch((error) => console.error("feedback email failed:", error));
  return json({ ok: true });
};

/** Emails the note through Cloudflare Email Sending, when it's set up */
export const notify = async (env: Env, input: FeedbackInput, fetcher: typeof fetch = fetch): Promise<void> => {
  if (!env.EMAIL_API_TOKEN || !env.CF_ACCOUNT_ID || !env.FEEDBACK_TO || !env.FEEDBACK_FROM) return;
  const text = [`Stadium open: ${input.stadium ?? "none"}`, "", input.message].join("\n");
  const r = await fetcher(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/email/sending/send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.EMAIL_API_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.FEEDBACK_FROM,
      to: env.FEEDBACK_TO,
      subject: `Stadiumap feedback: ${input.message.slice(0, 60)}`,
      text,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
};
