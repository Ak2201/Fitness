import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { SAMPLE_EXPORT } from "./__fixtures__/sampleExport";
import { isMainExportXml, readHealthExport } from "./readExport";

const opts = { minDate: "2024-12-01", maxDate: "2026-12-02" };

function zipFile(files: Record<string, string>, name = "export.zip") {
  const bytes = zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])), { level: 6 });
  return Object.assign(new Blob([bytes as BlobPart]), { name });
}

describe("isMainExportXml", () => {
  it.each([
    ["apple_health_export/export.xml", true],
    ["apple_health_export/eksport.xml", true],
    ["export.xml", true],
    ["apple_health_export/export_cda.xml", false],
    ["apple_health_export/workout-routes/route_2026.gpx", false],
    ["apple_health_export/electrocardiograms/ecg.csv", false],
    ["a/b/c.xml", false],
  ])("%s -> %s", (p, ok) => expect(isMainExportXml(p)).toBe(ok));
});

describe("readHealthExport", () => {
  it("reads the main XML from a ZIP, ignoring other files, and reports progress", async () => {
    const progress: number[] = [];
    const file = zipFile({
      "apple_health_export/export_cda.xml": "<ClinicalDocument/>",
      "apple_health_export/workout-routes/route.gpx": "<gpx/>",
      "apple_health_export/export.xml": SAMPLE_EXPORT,
    });
    const s = await readHealthExport(file, { ...opts, onProgress: (f) => progress.push(f) });
    expect(s.dailyEnergy).toEqual([
      { date: "2026-11-30", activeKcal: 500 },
      { date: "2026-12-01", activeKcal: 100 },
    ]);
    expect(s.workouts).toHaveLength(2);
    expect(s.weighIns).toHaveLength(2);
    expect(progress.at(-1)).toBe(1);
  });

  it("reads a bare export.xml too", async () => {
    const file = Object.assign(new Blob([SAMPLE_EXPORT]), { name: "export.xml" });
    expect((await readHealthExport(file, opts)).workouts.map((w) => w.type)).toEqual(["badminton", "strength"]);
  });

  it("handles a large export without loading it whole (20,000 records)", async () => {
    const rec = (i: number) =>
      `<Record type="HKQuantityTypeIdentifierActiveEnergyBurned" sourceName="Watch" unit="kcal" startDate="2026-11-${String((i % 28) + 1).padStart(2, "0")} 10:00:00 +0530" endDate="x" value="1"/>\n`;
    const xml = `<?xml version="1.0"?>\n<HealthData>\n${Array.from({ length: 20000 }, (_, i) => rec(i)).join("")}</HealthData>`;
    const s = await readHealthExport(zipFile({ "apple_health_export/export.xml": xml }), opts);
    expect(s.dailyEnergy).toHaveLength(28);
    expect(s.dailyEnergy.reduce((t, d) => t + d.activeKcal, 0)).toBe(20000);
  });

  it("explains when the ZIP has no health data", async () => {
    await expect(readHealthExport(zipFile({ "photos/cat.jpg": "x" }), opts)).rejects.toThrow("NO_EXPORT_XML");
  });
});
