/** The few R2 bucket methods we use (a binding named PHOTOS in Cloudflare Pages). */
export interface PhotoBucket {
  get(key: string): Promise<{ body: ReadableStream } | null>;
  put(key: string, value: ArrayBuffer | Uint8Array, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  delete(keys: string | string[]): Promise<void>;
  list(options: { prefix: string; cursor?: string }): Promise<{ objects: { key: string }[]; truncated: boolean; cursor?: string }>;
}

import type { UsageStore } from "./aiUsage";

export interface Env {
  /** R2 bucket for signed-in users' visit photos; without it photos stay in the browser */
  PHOTOS?: PhotoBucket;
  API_KEY?: string;
  /** KV shared with the admin site: AI calls and tokens per day */
  AI_USAGE?: UsageStore;
  DATABASE_URL?: string;
  SESSION_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  /** Email for each feedback note (all four needed): a token that can send email, its account and the two addresses */
  EMAIL_API_TOKEN?: string;
  CF_ACCOUNT_ID?: string;
  FEEDBACK_TO?: string;
  FEEDBACK_FROM?: string;
}
