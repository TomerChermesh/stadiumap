/** The KV methods we use (a binding named AI_USAGE in Cloudflare Pages, shared with the admin site). */
export interface UsageStore {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface TokenUsage {
  input: number;
  output: number;
}

interface DayUsage {
  calls: number;
  input: number;
  output: number;
  models: Record<string, number>;
}

const KEEP_SECONDS = 120 * 24 * 60 * 60;

/**
 * Adds one AI call and its tokens to today's total (UTC), under "stadiumap:YYYY-MM-DD".
 * Read-then-write, so two calls in the same instant can count as one; fine for a daily overview.
 * Never throws: counting must not break the request.
 */
export const recordAiUsage = async (store: UsageStore | undefined, model: string, usage: TokenUsage | undefined): Promise<void> => {
  if (!store || !usage) return;
  try {
    const key = `stadiumap:${new Date().toISOString().slice(0, 10)}`;
    const day = ((await store.get(key, "json")) as DayUsage | null) ?? { calls: 0, input: 0, output: 0, models: {} };
    day.calls += 1;
    day.input += usage.input;
    day.output += usage.output;
    day.models[model] = (day.models[model] ?? 0) + 1;
    await store.put(key, JSON.stringify(day), { expirationTtl: KEEP_SECONDS });
  } catch (error) {
    console.error("AI usage not recorded:", error);
  }
};
