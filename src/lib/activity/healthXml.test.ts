import { describe, expect, it } from "vitest";
import { HealthAggregator, localDate, stableId, toIso, toKcal, toKg, WANTED_RECORD_TYPES } from "./aggregate";
import { SAMPLE_EXPORT } from "./__fixtures__/sampleExport";
import { HealthXmlReader, parseAttributes, type HealthRecord, type HealthWorkout } from "./healthXml";


function readAll(xml: string, chunkSize: number) {
  const records: HealthRecord[] = [];
  const workouts: HealthWorkout[] = [];
  const reader = new HealthXmlReader({ record: (r) => records.push(r), workout: (w) => workouts.push(w) }, WANTED_RECORD_TYPES);
  for (let i = 0; i < xml.length; i += chunkSize) reader.push(xml.slice(i, i + chunkSize));
  reader.end();
  return { records, workouts };
}

describe("HealthXmlReader", () => {
  const whole = readAll(SAMPLE_EXPORT, SAMPLE_EXPORT.length);

  it("reads wanted records only, skipping the DTD, comments, child elements and other types", () => {
    expect(whole.records.map((r) => [r.type.replace("HKQuantityTypeIdentifier", ""), r.value])).toEqual([
      ["ActiveEnergyBurned", 40.5],
      ["ActiveEnergyBurned", 459.5],
      ["ActiveEnergyBurned", 120],
      ["ActiveEnergyBurned", 418.4],
      ["BodyMass", 80.2],
      ["BodyMass", 80.9],
      ["BodyMass", 176.4],
    ]);
    expect(whole.records[0].sourceName).toBe("Arun's Apple Watch");
  });

  it("reads both workout formats (attribute energy and WorkoutStatistics)", () => {
    expect(whole.workouts.map((w) => [w.activityType.replace("HKWorkoutActivityType", ""), w.duration, w.energy])).toEqual([
      ["Badminton", 62.5, { value: 455, unit: "kcal" }],
      ["FunctionalStrengthTraining", 48, { value: 231.4, unit: "kcal" }],
      ["Walking", null, null],
    ]);
  });

  it.each([1, 2, 7, 13, 64, 500])("gives identical results when fed in %i-character chunks", (size) => {
    expect(readAll(SAMPLE_EXPORT, size)).toEqual(whole);
  });

  it("handles '>' inside attribute values", () => {
    const xml = `<Record type="HKQuantityTypeIdentifierBodyMass" sourceName="a > b" unit="kg" startDate="2026-11-30 07:00:00 +0530" endDate="x" value="70"/>`;
    expect(readAll(xml, 5).records[0].sourceName).toBe("a > b");
  });

  it("decodes entities", () => {
    expect(parseAttributes(`<X a="Tom &amp; Jerry&#39;s &#x41;"/>`)).toEqual({ a: "Tom & Jerry's A" });
  });
});

describe("unit and date helpers", () => {
  it("converts energy and weight", () => {
    expect(toKcal(418.4, "kJ")).toBeCloseTo(100);
    expect(toKcal(250, "Cal")).toBe(250);
    expect(toKcal(1, "J")).toBeNull();
    expect(toKg(176.4, "lb")).toBeCloseTo(80.01, 2);
    expect(toKg(12, "st")).toBeCloseTo(76.2, 1);
  });
  it("uses Apple's local date and converts to ISO", () => {
    expect(localDate("2026-11-30 23:30:00 +0530")).toBe("2026-11-30");
    expect(toIso("2026-11-30 23:30:00 +0530")).toBe("2026-11-30T18:00:00.000Z");
    expect(localDate("garbage")).toBeNull();
  });
  it("stable ids are deterministic and distinct", () => {
    expect(stableId("a")).toBe(stableId("a"));
    expect(stableId("a")).not.toBe(stableId("b"));
    expect(stableId("x")).toMatch(/^ah-[0-9a-f]{16}$/);
  });
});

describe("HealthAggregator", () => {
  const agg = new HealthAggregator("2024-12-01", "2026-12-02");
  for (const r of readAll(SAMPLE_EXPORT, 100).records) agg.addRecord(r);
  for (const w of readAll(SAMPLE_EXPORT, 100).workouts) agg.addWorkout(w);
  const s = agg.summary();

  it("per day uses the source with the highest active energy (Watch 500 > iPhone 120, not 620)", () => {
    expect(s.dailyEnergy).toEqual([
      { date: "2026-11-30", activeKcal: 500 },
      { date: "2026-12-01", activeKcal: 100 },
    ]);
  });

  it("keeps the last weigh-in of each day, converted to kg", () => {
    expect(s.weighIns).toEqual([
      { date: "2026-11-30", weightKg: 80.9 },
      { date: "2026-12-01", weightKg: 80 },
    ]);
  });

  it("maps workouts and drops ones outside the date range", () => {
    expect(s.workouts.map((w) => [w.type, w.name, w.performedOn, w.durationMin, w.calories])).toEqual([
      ["badminton", "Badminton", "2026-11-30", 62.5, 455],
      ["strength", "Functional Strength Training", "2026-12-01", 48, 231],
    ]);
    expect(s.workouts[0].startedAt).toBe("2026-11-30T12:30:00.000Z");
    expect(s.range).toEqual({ from: "2026-11-30", to: "2026-12-01" });
  });

  it("re-reading the same workout gives the same id (no duplicates)", () => {
    const again = new HealthAggregator("2024-12-01", "2026-12-02");
    for (const w of readAll(SAMPLE_EXPORT, 33).workouts) again.addWorkout(w);
    expect(again.summary().workouts.map((w) => w.externalId)).toEqual(s.workouts.map((w) => w.externalId));
  });

  it("computes duration from dates when missing, and ignores impossible values", () => {
    const a = new HealthAggregator("2024-01-01", "2026-12-31");
    a.addWorkout({ activityType: "HKWorkoutActivityTypeRunning", sourceName: "x", duration: null, durationUnit: "min", startDate: "2026-11-01 07:00:00 +0000", endDate: "2026-11-01 07:40:00 +0000", energy: null });
    a.addWorkout({ activityType: "HKWorkoutActivityTypeRunning", sourceName: "y", duration: 3000, durationUnit: "min", startDate: "2026-11-02 07:00:00 +0000", endDate: "", energy: null });
    expect(a.summary().workouts.map((w) => [w.durationMin, w.calories])).toEqual([[40, null]]);
  });

  it("skips workouts saved by the FitPlan watch app (those gym sessions are already in the app)", () => {
    const a = new HealthAggregator("2024-01-01", "2026-12-31");
    const w = { activityType: "HKWorkoutActivityTypeTraditionalStrengthTraining", duration: 60, durationUnit: "min", startDate: "2026-11-01 17:00:00 +0000", endDate: "", energy: null };
    a.addWorkout({ ...w, sourceName: "FitPlan" });
    a.addWorkout({ ...w, sourceName: "Workout", startDate: "2026-11-02 17:00:00 +0000" });
    expect(a.summary().workouts.map((x) => x.performedOn)).toEqual(["2026-11-02"]);
  });
});
