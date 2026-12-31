import { describe, expect, it } from "vitest";
import { recordAiUsage, type UsageStore } from "../server/aiUsage";

const memoryStore = () => {
  const data = new Map<string, string>();
  const store: UsageStore = {
    get: async (key) => (data.has(key) ? JSON.parse(data.get(key)!) : null),
    put: async (key, value) => void data.set(key, value),
  };
  return { store, data };
};

describe("recordAiUsage", () => {
  it("adds calls and tokens to today's total", async () => {
    const { store, data } = memoryStore();
    await recordAiUsage(store, "gemini-3.5-flash-lite", { input: 100, output: 30 });
    await recordAiUsage(store, "gemini-3.5-flash-lite", { input: 50, output: 20 });
    const [key, value] = [...data.entries()][0];
    expect(key).toMatch(/^stadiumap:\d{4}-\d{2}-\d{2}$/);
    expect(JSON.parse(value)).toEqual({ calls: 2, input: 150, output: 50, models: { "gemini-3.5-flash-lite": 2 } });
  });

  it("does nothing without a store or usage, and never throws", async () => {
    const { store, data } = memoryStore();
    await recordAiUsage(undefined, "m", { input: 1, output: 1 });
    await recordAiUsage(store, "m", undefined);
    expect(data.size).toBe(0);
    const broken: UsageStore = { get: async () => { throw new Error("down"); }, put: async () => {} };
    await expect(recordAiUsage(broken, "m", { input: 1, output: 1 })).resolves.toBeUndefined();
  });
});
