import { describe, expect, it } from "vitest";
import { applyImport, defaultAction, distanceMeters, groupPhotos, ImportedPhoto, nearestStadium, photoIdsOf } from "../shared/photoMatch";
import { addLogEntry, setVisits, toVisitedStadium, visitsOf } from "../shared/visitedStadiums";
import { Stadium } from "../types";

const stadium = (id: string, lat: number, lng: number): Stadium => ({
  id,
  name: id,
  city: "City",
  country: "Country",
  capacity: 1,
  homeTeams: [],
  coordinates: { lat, lng },
});
const campNou = stadium("camp-nou", 41.3809, 2.1228);
const sammyOfer = stadium("sammy-ofer", 32.7834, 34.9655);
const bloomfield = stadium("bloomfield", 32.0527, 34.7614);
const all = [campNou, sammyOfer, bloomfield];
const byId = new Map(all.map((s) => [s.id, s]));

const p = (id: string, date?: string, stadiumId?: string): ImportedPhoto => ({
  photo: { id, width: 100, height: 100 },
  date,
  stadiumId,
});

describe("matching photos to stadiums", () => {
  it("measures distance", () => {
    expect(Math.round(distanceMeters(campNou.coordinates, { lat: 41.3809, lng: 2.1348 }) / 100)).toBe(10);
  });

  it("takes the nearest stadium inside 700 m", () => {
    expect(nearestStadium({ lat: 41.3815, lng: 2.1235 }, all)?.id).toBe("camp-nou");
    expect(nearestStadium({ lat: 41.39, lng: 2.14 }, all)).toBeNull();
    expect(nearestStadium({ lat: 0, lng: 0 }, [stadium("stub", 0, 0)])).toBeNull();
  });

  it("groups by stadium and day, newest first, dropping unplaced", () => {
    const groups = groupPhotos([
      p("photo00001", "2024-03-14", "camp-nou"),
      p("photo00002", "2024-03-14", "camp-nou"),
      p("photo00003", "2024-03-15", "camp-nou"),
      p("photo00004", "2023-10-01", "sammy-ofer"),
      p("photo00005", undefined, "bloomfield"),
      p("photo00006", "2024-01-01"),
    ]);
    expect(groups.map((g) => [g.stadiumId, g.date, g.photos.length])).toEqual([
      ["camp-nou", "2024-03-15", 1],
      ["camp-nou", "2024-03-14", 2],
      ["sammy-ofer", "2023-10-01", 1],
      ["bloomfield", undefined, 1],
    ]);
  });
});

describe("what an import does", () => {
  it("a stadium not yet visited becomes a first visit", () => {
    const [group] = groupPhotos([p("photo00001", "2024-03-14", "camp-nou")]);
    expect(defaultAction(group, undefined)).toEqual({ kind: "new" });
    const next = applyImport([], [{ group, action: { kind: "new" } }], byId);
    expect(next).toHaveLength(1);
    expect(visitsOf(next[0])).toBe(1);
    expect(next[0].log![0]).toMatchObject({ date: "2024-03-14", photos: [{ id: "photo00001" }] });
  });

  it("two days at a new stadium are two visits", () => {
    const groups = groupPhotos([p("photo00001", "2024-03-14", "camp-nou"), p("photo00002", "2022-11-05", "camp-nou")]);
    const next = applyImport([], groups.map((group) => ({ group, action: defaultAction(group, undefined) })), byId);
    expect(visitsOf(next[0])).toBe(2);
    expect(next[0].log).toHaveLength(2);
  });

  it("counted visits without dates get filled, not added", () => {
    const visited = [setVisits(toVisitedStadium(campNou), 3)];
    const [group] = groupPhotos([p("photo00001", "2024-03-14", "camp-nou")]);
    const action = defaultAction(group, visited[0]);
    expect(action).toEqual({ kind: "fill" });
    const next = applyImport(visited, [{ group, action }], byId);
    expect(visitsOf(next[0])).toBe(3);
    expect(next[0].log).toHaveLength(1);
  });

  it("photos from a day already in the passport join that visit", () => {
    const visited = [addLogEntry(toVisitedStadium(campNou), { id: "visit000a", date: "2024-03-14", match: "Barça 3-1 Madrid", photos: [{ id: "photo00009", width: 1, height: 1 }] }, false)];
    const [group] = groupPhotos([p("photo00001", "2024-03-14", "camp-nou")]);
    const action = defaultAction(group, visited[0]);
    expect(action).toEqual({ kind: "attach", entryId: "visit000a" });
    const next = applyImport(visited, [{ group, action }], byId);
    expect(visitsOf(next[0])).toBe(1);
    expect(next[0].log![0].match).toBe("Barça 3-1 Madrid");
    expect(next[0].log![0].photos!.map((x) => x.id).sort()).toEqual(["photo00001", "photo00009"]);
  });

  it("a visit counted once with a date gets a new visit on another day", () => {
    const visited = [addLogEntry(toVisitedStadium(campNou), { id: "visit000a", date: "2020-01-01" }, false)];
    const [group] = groupPhotos([p("photo00001", "2024-03-14", "camp-nou")]);
    expect(defaultAction(group, visited[0])).toEqual({ kind: "new" });
    const next = applyImport(visited, [{ group, action: { kind: "new" } }], byId);
    expect(visitsOf(next[0])).toBe(2);
  });

  it("keeps other stadiums and skips unknown ids", () => {
    const visited = [toVisitedStadium(bloomfield)];
    const groups = groupPhotos([p("photo00001", "2024-03-14", "camp-nou"), p("photo00002", "2024-03-14", "nowhere")]);
    const next = applyImport(visited, groups.map((group) => ({ group, action: { kind: "new" as const } })), byId);
    expect(next.map((v) => v.id).sort()).toEqual(["bloomfield", "camp-nou"]);
    expect([...photoIdsOf(next)]).toEqual(["photo00001"]);
  });
});
