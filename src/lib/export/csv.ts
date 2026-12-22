import { strToU8, zipSync } from "fflate";

/**
 * "Download my data": every table as CSV (opens in Excel, Numbers, Google Sheets), zipped.
 * Text that a spreadsheet would treat as a formula (= + - @) gets a leading apostrophe.
 */
const FORMULA = /^[=+\-@\t\r]/;

function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = typeof v === "object" ? JSON.stringify(v) : String(v);
  if (typeof v === "string" && FORMULA.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: readonly Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((c) => c !== "user_id");
  const lines = [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))];
  return `${lines.join("\r\n")}\r\n`;
}

const README = (date: string, names: string[]) => `FitPlan data export, ${date}

One CSV file per kind of data:
${names.map((n) => `  ${n}.csv`).join("\n")}

Dates are YYYY-MM-DD; times are UTC. Weights in kg, lengths in cm, energy in kcal.
Food entries keep the nutrition per unit as it was when you logged them.
Progress and workout photos aren't in this file: download them from Your data → Download photos.
Shortcut keys and notification subscriptions are left out on purpose (they're secrets).
`;

export function buildExportZip(tables: readonly { name: string; rows: readonly Record<string, unknown>[] }[], date: string): Uint8Array {
  const files: Record<string, Uint8Array> = { "README.txt": strToU8(README(date, tables.map((t) => t.name))) };
  for (const t of tables) files[`${t.name}.csv`] = strToU8(toCsv(t.rows));
  return zipSync(files, { level: 6 });
}
