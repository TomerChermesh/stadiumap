import { describe, expect, it } from "vitest";
import { handleApi } from "../server/router";
import { Env, PhotoBucket } from "../server/env";
import { createSessionCookie } from "../server/session";
import { buildPrompt } from "../server/gemini";

const SECRET = "test-secret-test-secret-test-secret";

const fakeBucket = () => {
  const store = new Map<string, Uint8Array>();
  const bucket: PhotoBucket = {
    async get(key) {
      const v = store.get(key);
      return v ? { body: new Response(v as unknown as BodyInit).body! } : null;
    },
    async put(key, value) {
      store.set(key, value instanceof Uint8Array ? value : new Uint8Array(value));
    },
    async delete(keys) {
      for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k);
    },
    async list({ prefix }) {
      return { objects: [...store.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })), truncated: false };
    },
  };
  return { store, bucket };
};

const env = (bucket?: PhotoBucket): Env => ({
  PHOTOS: bucket,
  DATABASE_URL: "postgres://unused",
  SESSION_SECRET: SECRET,
  GOOGLE_CLIENT_ID: "client",
});

const cookieFor = async (sub: string) => (await createSessionCookie(sub, SECRET)).split(";")[0];
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

const call = async (e: Env, method: string, path: string, init: { cookie?: string; type?: string; body?: BodyInit } = {}) => {
  const headers = new Headers();
  if (init.cookie) headers.set("Cookie", init.cookie);
  if (init.type) headers.set("Content-Type", init.type);
  return handleApi(new Request(`https://stadiumap.test${path}`, { method, headers, body: init.body }), e);
};

describe("/api/photos", () => {
  it("is off without a bucket", async () => {
    const res = await call(env(), "GET", "/api/photos/photo00001/thumb", { cookie: await cookieFor("alice") });
    expect(res.status).toBe(503);
  });

  it("needs a session", async () => {
    const { bucket } = fakeBucket();
    const res = await call(env(bucket), "GET", "/api/photos/photo00001/thumb");
    expect(res.status).toBe(401);
  });

  it("stores, serves and deletes a user's JPEG", async () => {
    const { bucket, store } = fakeBucket();
    const cookie = await cookieFor("alice");
    const put = await call(env(bucket), "PUT", "/api/photos/photo00001/full", { cookie, type: "image/jpeg", body: jpeg });
    expect(put.status).toBe(200);
    expect([...store.keys()]).toEqual(["u/alice/photo00001/full"]);

    const get = await call(env(bucket), "GET", "/api/photos/photo00001/full", { cookie });
    expect(get.status).toBe(200);
    expect(get.headers.get("Content-Type")).toBe("image/jpeg");
    expect(new Uint8Array(await get.arrayBuffer())).toEqual(jpeg);

    const del = await call(env(bucket), "DELETE", "/api/photos/photo00001", { cookie, type: "application/json", body: "{}" });
    expect(del.status).toBe(200);
    expect(store.size).toBe(0);
  });

  it("keeps users apart", async () => {
    const { bucket } = fakeBucket();
    await call(env(bucket), "PUT", "/api/photos/photo00001/thumb", { cookie: await cookieFor("alice"), type: "image/jpeg", body: jpeg });
    const res = await call(env(bucket), "GET", "/api/photos/photo00001/thumb", { cookie: await cookieFor("bob") });
    expect(res.status).toBe(404);
  });

  it("refuses non-JPEGs, big files, odd ids and form posts", async () => {
    const { bucket } = fakeBucket();
    const cookie = await cookieFor("alice");
    const e = env(bucket);
    expect((await call(e, "PUT", "/api/photos/photo00001/thumb", { cookie, type: "image/jpeg", body: new Uint8Array([1, 2, 3, 4]) })).status).toBe(415);
    expect((await call(e, "PUT", "/api/photos/photo00001/thumb", { cookie, type: "image/jpeg", body: new Uint8Array(500_000).fill(0xff) })).status).toBe(413);
    expect((await call(e, "PUT", "/api/photos/..%2Fbob/thumb", { cookie, type: "image/jpeg", body: jpeg })).status).toBe(404);
    expect((await call(e, "PUT", "/api/photos/photo00001/huge", { cookie, type: "image/jpeg", body: jpeg })).status).toBe(404);
    expect((await call(e, "PUT", "/api/photos/photo00001/thumb", { cookie, type: "multipart/form-data", body: jpeg })).status).toBe(415);
  });
});

describe("gemini photo prompts", () => {
  it("accepts a base64 image and a date", () => {
    const req = buildPrompt({ action: "photo", image: "QUJDRA==", date: "2024-03-14" });
    expect(req?.image).toBe("QUJDRA==");
    expect(req?.prompt).toContain("2024-03-14");
  });
  it("rejects bad images", () => {
    expect(buildPrompt({ action: "photo", image: "not base64!" })).toBeNull();
    expect(buildPrompt({ action: "photo", image: "A".repeat(500_000) })).toBeNull();
  });
  it("checks nearby coordinates", () => {
    expect(buildPrompt({ action: "nearby", lat: 41.38, lng: 2.12 })?.prompt).toContain("41.38");
    expect(buildPrompt({ action: "nearby", lat: 200, lng: 2 })).toBeNull();
  });
});
