import { Unzip, UnzipInflate } from "fflate";
import { HealthAggregator, WANTED_RECORD_TYPES, type ImportSummary } from "./aggregate";
import { HealthXmlReader } from "./healthXml";

export interface ReadOptions {
  minDate: string;
  maxDate: string;
  onProgress?: (fraction: number) => void;
}

/**
 * Which file inside the export ZIP is the main health data. Apple may localise the file name
 * (e.g. "eksport.xml"), so match any top-level XML under the export folder except the clinical
 * records file (export_cda.xml).
 */
export function isMainExportXml(path: string): boolean {
  const parts = path.split("/").filter(Boolean);
  if (parts.length < 1 || parts.length > 2) return false;
  const base = parts[parts.length - 1].toLowerCase();
  return base.endsWith(".xml") && !base.includes("cda");
}

/**
 * Reads an Apple Health export (ZIP or export.xml) chunk by chunk, so multi-GB files never sit in
 * memory, and returns only the daily totals, workouts and weigh-ins we keep. Runs in the browser
 * (inside a Web Worker) or in Node for tests.
 */
export async function readHealthExport(file: Blob & { name?: string }, opts: ReadOptions): Promise<ImportSummary> {
  const agg = new HealthAggregator(opts.minDate, opts.maxDate);
  const reader = new HealthXmlReader({ record: (r) => agg.addRecord(r), workout: (w) => agg.addWorkout(w) }, WANTED_RECORD_TYPES);
  const decoder = new TextDecoder("utf-8");
  const isXml = (file.name ?? "").toLowerCase().endsWith(".xml");

  let found = isXml;
  let unzip: Unzip | null = null;
  if (!isXml) {
    unzip = new Unzip();
    unzip.register(UnzipInflate);
    unzip.onfile = (entry) => {
      if (found || !isMainExportXml(entry.name)) return; // skip routes, ECGs, CDA, etc.
      found = true;
      entry.ondata = (err, data, final) => {
        if (err) throw err;
        reader.push(decoder.decode(data, { stream: !final }));
      };
      entry.start();
    };
  }

  const total = file.size || 1;
  let readBytes = 0;
  let lastReported = 0;
  const streamReader = file.stream().getReader();
  for (;;) {
    const { done, value } = await streamReader.read();
    if (done) break;
    readBytes += value.byteLength;
    if (isXml) reader.push(decoder.decode(value, { stream: true }));
    else unzip!.push(value, false);
    const fraction = readBytes / total;
    if (opts.onProgress && fraction - lastReported >= 0.01) {
      lastReported = fraction;
      opts.onProgress(Math.min(fraction, 0.99));
    }
  }
  if (isXml) reader.push(decoder.decode());
  else unzip!.push(new Uint8Array(0), true);
  reader.end();

  if (!found) throw new Error("NO_EXPORT_XML");
  opts.onProgress?.(1);
  return agg.summary();
}
