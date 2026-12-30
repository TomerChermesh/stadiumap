import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readPhotoMeta } from "../services/photoFiles";

const fixture = (name: string) => new Blob([readFileSync(new URL(`./fixtures/${name}.jpg`, import.meta.url))], { type: "image/jpeg" });

describe("reading photo metadata", () => {
  it("reads date and location", async () => {
    const meta = await readPhotoMeta(fixture("campnou-1"));
    expect(meta.date).toBe("2024-03-14");
    expect(meta.takenAt).toBe("2024-03-14T20:15");
    expect(meta.coords!.lat).toBeCloseTo(41.3812, 3);
    expect(meta.coords!.lng).toBeCloseTo(2.1231, 3);
  });

  it("reads a date without a location", async () => {
    const meta = await readPhotoMeta(fixture("nogps-1"));
    expect(meta).toEqual({ date: "2021-05-20", takenAt: "2021-05-20T20:00", coords: undefined });
  });

  it("copes with no metadata at all", async () => {
    const meta = await readPhotoMeta(fixture("nothing-1"));
    expect(meta.date).toBeUndefined();
    expect(meta.coords).toBeUndefined();
  });

  it("copes with a file that isn't an image", async () => {
    expect(await readPhotoMeta(new Blob(["hello"]))).toEqual({});
  });
});
