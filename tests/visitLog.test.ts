import { describe, expect, it } from "vitest";
import {
  addLogEntry,
  mergeVisitedStadiums,
  minVisitsOf,
  parseVisitedStadiums,
  removeLogEntry,
  setVisits,
  toVisitedStadium,
  visitsOf,
  VisitedStadium,
} from "../shared/visitedStadiums";
import { Stadium } from "../types";

const campNou: Stadium = {
  id: "camp-nou",
  name: "Spotify Camp Nou",
  city: "Barcelona",
  country: "Spain",
  capacity: 99354,
  homeTeams: ["FC Barcelona"],
  coordinates: { lat: 41.3809, lng: 2.1228 },
};

const photo = (id: string) => ({ id, width: 1600, height: 1200, takenAt: "2024-03-14T20:15" });

describe("visit log", () => {
  it("counts visits as at least the log length", () => {
    const base = toVisitedStadium(campNou);
    expect(visitsOf(base)).toBe(1);
    const withTwo = addLogEntry(addLogEntry(base, { id: "visit000a", date: "2024-03-14" }, false), { id: "visit000b", date: "2023-01-02" }, true);
    expect(withTwo.log).toHaveLength(2);
    expect(visitsOf(withTwo)).toBe(2);
    expect(minVisitsOf(withTwo)).toBe(2);
  });

  it("filling a counted visit keeps the count", () => {
    const five = setVisits(toVisitedStadium(campNou), 5);
    const dated = addLogEntry(five, { id: "visit000a", date: "2024-03-14" }, false);
    expect(visitsOf(dated)).toBe(5);
    expect(dated.log).toHaveLength(1);
  });

  it("can't step below dated visits", () => {
    const entry = addLogEntry(addLogEntry(toVisitedStadium(campNou), { id: "visit000a" }, false), { id: "visit000b" }, true);
    expect(visitsOf(setVisits(entry, 1))).toBe(2);
  });

  it("removing a visit can uncount it", () => {
    const entry = setVisits(addLogEntry(toVisitedStadium(campNou), { id: "visit000a", date: "2024-03-14" }, false), 3);
    expect(visitsOf(removeLogEntry(entry, "visit000a", true))).toBe(2);
    const kept = removeLogEntry(entry, "visit000a", false);
    expect(visitsOf(kept)).toBe(3);
    expect(kept.log).toBeUndefined();
  });

  it("sorts newest first, undated last", () => {
    let entry = toVisitedStadium(campNou);
    entry = addLogEntry(entry, { id: "visit000a", date: "2021-05-01" }, false);
    entry = addLogEntry(entry, { id: "visit000b" }, true);
    entry = addLogEntry(entry, { id: "visit000c", date: "2024-03-14" }, true);
    expect(entry.log!.map((e) => e.id)).toEqual(["visit000c", "visit000a", "visit000b"]);
  });

  it("round-trips through JSON and drops bad fields", () => {
    const entry: VisitedStadium = {
      ...toVisitedStadium(campNou),
      log: [
        { id: "visit000a", date: "2024-03-14", match: "Barça 3-1 Real Madrid", photos: [photo("photo00001")] },
        { id: "x", date: "2024-03-14" } as never,
        { id: "visit000c", date: "14/03/2024", photos: [{ id: "bad id!", width: 1, height: 1 }] } as never,
      ],
    };
    const parsed = parseVisitedStadiums(JSON.parse(JSON.stringify([entry])))!;
    expect(parsed[0].log).toEqual([
      { id: "visit000a", date: "2024-03-14", match: "Barça 3-1 Real Madrid", photos: [photo("photo00001")] },
      { id: "visit000c" },
    ]);
    expect(visitsOf(parsed[0])).toBe(2);
  });

  it("merging two devices keeps photos from both copies of a visit", () => {
    const a = addLogEntry(toVisitedStadium(campNou), { id: "visit000a", date: "2024-03-14", photos: [photo("photo00001")] }, false);
    const b = addLogEntry(toVisitedStadium(campNou), { id: "visit000a", date: "2024-03-14", photos: [{ ...photo("photo00002"), cloud: true }] }, false);
    const c = addLogEntry(toVisitedStadium(campNou), { id: "visit000z", date: "2019-08-01" }, false);
    const [merged] = mergeVisitedStadiums([a], [b], [c]);
    expect(merged.log!.map((e) => e.id)).toEqual(["visit000a", "visit000z"]);
    expect(merged.log![0].photos!.map((p) => p.id).sort()).toEqual(["photo00001", "photo00002"]);
    expect(visitsOf(merged)).toBe(2);
  });

  it("old saves without a log still parse", () => {
    const parsed = parseVisitedStadiums(["camp-nou", { ...toVisitedStadium(campNou), id: "anfield", visits: 4 }])!;
    expect(parsed.map((p) => visitsOf(p))).toEqual([1, 4]);
    expect(parsed.every((p) => p.log === undefined)).toBe(true);
  });
});
