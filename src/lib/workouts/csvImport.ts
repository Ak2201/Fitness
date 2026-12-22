/**
 * Importing workouts from another tracker's CSV export. Everything here is pure: the browser parses the
 * file (it is never uploaded), the user maps exercise names, and only the resulting workouts are sent to
 * the server in batches, where `buildImportRows` re-checks every value before anything is written.
 *
 * Supported layouts are detected from the header row, not from the app that made the file:
 * - "workout-sets": one row per set with a workout name and a start time (comma or semicolon separated).
 * - "exercise-log": one row per set with only a date and an exercise (each day becomes one workout).
 */
import { checkSetValues } from "@/lib/validation/workout";
import { KG_PER_LB, M_PER_MI, M_PER_YD } from "@/lib/units";
import { localParts, MAX_DURATION_SECONDS, zonedToUtc } from "./editTimes";
import { type TrackingType, TRACKING_FIELDS } from "./tracking";

// ---------------------------------------------------------------------------------------------
// Limits (match the database checks)
// ---------------------------------------------------------------------------------------------

/** Biggest file we read (the browser holds it in memory). */
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
/** workout_sets.set_number is 1–20. */
export const MAX_SETS_PER_EXERCISE = 20;
/** workout_sets.position is 1–20 (workout_exercises allows 30, sets don't). */
export const MAX_EXERCISES_PER_WORKOUT = 20;
/** Per server call: at most this many workouts and sets (keeps requests well under the 1 MB action limit). */
export const MAX_WORKOUTS_PER_BATCH = 100;
export const MAX_SETS_PER_BATCH = 2000;
export const WORKOUT_NAME_MAX = 40;
export const WORKOUT_NOTES_MAX = 500;
export const EXERCISE_NOTES_MAX = 300;
export const DEFAULT_WORKOUT_NAME = "Imported workout";
/** Time used for rows that only have a date (midday, so the date never shifts across zones). */
const DATE_ONLY_TIME = "12:00";

export const SET_TYPES = ["warmup", "normal", "drop", "failure"] as const;
export type ImportSetType = (typeof SET_TYPES)[number];
export type ImportWeightUnit = "kg" | "lb";
export type ImportDistanceUnit = "km" | "mi" | "m" | "yd";
export type DateOrder = "dmy" | "mdy";
export type CsvLayout = "workout-sets" | "exercise-log";

export const LAYOUT_LABELS: Record<CsvLayout, string> = {
  "workout-sets": "Workout log, one row per set",
  "exercise-log": "Exercise log by date (each day becomes one workout)",
};

// ---------------------------------------------------------------------------------------------
// CSV tokenising
// ---------------------------------------------------------------------------------------------

/** The separator used by the header line: the most common of comma, semicolon and tab outside quotes. */
export function sniffDelimiter(text: string): "," | ";" | "\t" {
  const counts = { ",": 0, ";": 0, "\t": 0 };
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && (ch === "\n" || ch === "\r")) break;
    else if (!quoted && ch in counts) counts[ch as keyof typeof counts]++;
  }
  const best = (Object.keys(counts) as (keyof typeof counts)[]).sort((a, b) => counts[b] - counts[a])[0];
  return counts[best] > 0 ? best : ",";
}

/** RFC 4180-style parsing: quoted fields, doubled quotes, separators and line breaks inside quotes, CRLF, BOM. */
export function parseCsv(text: string, delimiter: string = sniffDelimiter(text.replace(/^﻿/, ""))): string[][] {
  const src = text.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

// ---------------------------------------------------------------------------------------------
// Header detection
// ---------------------------------------------------------------------------------------------

type Field =
  | "start"
  | "end"
  | "date"
  | "workout"
  | "workoutDuration"
  | "exercise"
  | "setIndex"
  | "setType"
  | "weight"
  | "weightUnit"
  | "reps"
  | "distance"
  | "distanceUnit"
  | "seconds"
  | "rpe"
  | "notes"
  | "exerciseNotes"
  | "workoutNotes"
  | "superset";

/**
 * Header words (lowercase, letters and digits only) for each field, most specific first: when two columns
 * could be the same field ("Workout #" and "Workout Name"), the one matching an earlier word wins.
 */
const SYNONYMS: Record<Field, string[]> = {
  start: ["starttime", "startedat", "workoutstart", "startdate", "datetime", "start", "started"],
  end: ["endtime", "endedat", "finishtime", "finishedat", "enddate", "end", "ended", "finished"],
  date: ["date", "workoutdate", "performedon", "day"],
  workout: ["workoutname", "workouttitle", "title", "routinename", "sessionname", "workout", "routine", "session"],
  workoutDuration: ["workoutduration", "totalduration", "duration", "elapsedtime"],
  exercise: ["exercisename", "exercisetitle", "exercise", "movement", "lift"],
  setIndex: ["setorder", "setindex", "setnumber", "setno", "set"],
  setType: ["settype", "type"],
  weight: ["weight", "weightlifted", "load"],
  weightUnit: ["weightunit", "weightunits", "unit", "units"],
  reps: ["reps", "repetitions", "rep"],
  distance: ["distance"],
  distanceUnit: ["distanceunit", "distanceunits"],
  seconds: ["durationseconds", "seconds", "setduration", "timeseconds", "secs", "time"],
  rpe: ["rpe"],
  notes: ["notes", "setnotes", "note", "comment", "comments"],
  exerciseNotes: ["exercisenotes", "exercisenote"],
  workoutNotes: ["workoutnotes", "workoutnote", "workoutdescription", "description"],
  superset: ["supersetid", "supersetgroup", "superset"],
};

const WEIGHT_UNIT_WORDS: Record<string, ImportWeightUnit> = { kg: "kg", kgs: "kg", kilograms: "kg", lb: "lb", lbs: "lb", pounds: "lb" };
const DISTANCE_UNIT_WORDS: Record<string, ImportDistanceUnit> = {
  km: "km",
  kilometers: "km",
  kilometres: "km",
  mi: "mi",
  mile: "mi",
  miles: "mi",
  m: "m",
  meters: "m",
  metres: "m",
  yd: "yd",
  yards: "yd",
};

/** "Weight (lbs)" → { key: "weight", unit: "lbs" }; "distance_km" → { key: "distance", unit: "km" }. */
function splitHeader(raw: string): { key: string; unit: string | null } {
  const lower = raw.trim().toLowerCase();
  const paren = lower.match(/^(.*?)[\s_]*[([]\s*([a-z]+)\s*[)\]]\s*$/);
  if (paren) return { key: paren[1].replace(/[^a-z0-9]/g, ""), unit: paren[2] };
  const suffix = lower.match(/^(weight|distance)[\s_-]+([a-z]+)$/);
  if (suffix && (suffix[2] in WEIGHT_UNIT_WORDS || suffix[2] in DISTANCE_UNIT_WORDS)) return { key: suffix[1], unit: suffix[2] };
  return { key: lower.replace(/[^a-z0-9]/g, ""), unit: null };
}

export interface DetectedLayout {
  layout: CsvLayout;
  delimiter: "," | ";" | "\t";
  columns: Partial<Record<Field, number>>;
  /** Unit named in the header ("weight_kg", "Weight (lbs)"), else null. */
  weightUnit: ImportWeightUnit | null;
  distanceUnit: ImportDistanceUnit | null;
}

/** Works out which column holds what. Null when the file isn't a workout log we can read. */
export function detectLayout(header: string[], delimiter: "," | ";" | "\t" = ","): DetectedLayout | null {
  const columns: Partial<Record<Field, number>> = {};
  let weightUnit: ImportWeightUnit | null = null;
  let distanceUnit: ImportDistanceUnit | null = null;
  const rank: Partial<Record<Field, number>> = {};
  header.forEach((raw, i) => {
    const { key, unit } = splitHeader(raw);
    const field = (Object.keys(SYNONYMS) as Field[]).find((f) => SYNONYMS[f].includes(key));
    if (!field) return;
    if (field === "seconds" && unit && !["s", "sec", "secs", "seconds"].includes(unit)) return;
    const r = SYNONYMS[field].indexOf(key);
    if (rank[field] !== undefined && rank[field]! <= r) return;
    rank[field] = r;
    columns[field] = i;
    if (field === "weight") weightUnit = unit && WEIGHT_UNIT_WORDS[unit] ? WEIGHT_UNIT_WORDS[unit] : null;
    if (field === "distance") distanceUnit = unit && DISTANCE_UNIT_WORDS[unit] ? DISTANCE_UNIT_WORDS[unit] : null;
  });
  // A lone "date" column with times in it acts as the start.
  if (columns.start === undefined && columns.date !== undefined && columns.workout !== undefined) {
    columns.start = columns.date;
    delete columns.date;
  }
  // Without workouts there is no workout length: a "Duration" column is each set's time.
  if (columns.start === undefined && columns.workoutDuration !== undefined && columns.seconds === undefined) {
    columns.seconds = columns.workoutDuration;
    delete columns.workoutDuration;
  }
  if (columns.exercise === undefined) return null;
  const hasValue = [columns.reps, columns.weight, columns.distance, columns.seconds].some((c) => c !== undefined);
  if (!hasValue) return null;
  if (columns.start !== undefined) return { layout: "workout-sets", delimiter, columns, weightUnit, distanceUnit };
  if (columns.date !== undefined) return { layout: "exercise-log", delimiter, columns, weightUnit, distanceUnit };
  return null;
}

// ---------------------------------------------------------------------------------------------
// Cell parsing
// ---------------------------------------------------------------------------------------------

/** "62.5", "62,5" (decimal comma), "1,000" (thousands, comma files), "" → null. */
export function parseNumber(raw: string | undefined, decimalComma = false): number | null {
  if (raw === undefined) return null;
  let s = raw.trim().replace(/\s/g, "");
  if (s === "" || s === "-") return null;
  if (decimalComma) s = s.replace(",", ".");
  else if (/^-?\d+,\d{3}(\.\d+)?$/.test(s)) s = s.replace(",", "");
  else if (/^-?\d+,\d+$/.test(s)) s = s.replace(",", ".");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** "1h 5m", "65m", "1:05:00", "45:30", "3900", "90s", "1h" → seconds; null if unreadable. */
export function parseDuration(raw: string | undefined): number | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (s === "") return null;
  if (/^\d+(\.\d+)?$/.test(s)) return Math.round(Number(s));
  const clock = s.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
  if (clock) {
    const [a, b, c] = [Number(clock[1]), Number(clock[2]), clock[3] === undefined ? null : Number(clock[3])];
    return c === null ? a * 60 + b : a * 3600 + b * 60 + c;
  }
  const parts = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(h|hr|hrs|hours?|m|min|mins|minutes?|s|sec|secs|seconds?)\b/g)];
  if (!parts.length || parts.map((p) => p[0]).join("").replace(/\s/g, "") !== s.replace(/\s/g, "")) return null;
  return Math.round(parts.reduce((sum, [, n, u]) => sum + Number(n) * (u.startsWith("h") ? 3600 : u.startsWith("m") ? 60 : 1), 0));
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export interface ParsedDateTime {
  date: string;
  /** Wall-clock HH:MM, or null when the cell only has a date. */
  time: string | null;
  /** Minutes ahead of UTC when the cell names an offset ("Z", "+05:30"), else null (user's zone). */
  offsetMinutes: number | null;
}

const two = (n: number) => String(n).padStart(2, "0");

function validDate(y: number, m: number, d: number): string | null {
  if (y < 1970 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 ? `${y}-${two(m)}-${two(d)}` : null;
}

function parseClock(rest: string): { time: string | null; offsetMinutes: number | null } | null {
  const s = rest.trim().replace(/^[,t@\s]+/i, "");
  if (s === "") return { time: null, offsetMinutes: null };
  const m = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(am|pm)?\s*(z|utc|gmt|[+-]\d{2}:?\d{2})?$/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const ampm = m[4]?.toLowerCase();
  if (ampm) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (ampm === "pm" ? 12 : 0);
  }
  if (h > 23 || min > 59) return null;
  let offsetMinutes: number | null = null;
  const off = m[5]?.toLowerCase();
  if (off === "z" || off === "utc" || off === "gmt") offsetMinutes = 0;
  else if (off) {
    const o = off.match(/^([+-])(\d{2}):?(\d{2})$/)!;
    offsetMinutes = (o[1] === "-" ? -1 : 1) * (Number(o[2]) * 60 + Number(o[3]));
  }
  return { time: `${two(h)}:${two(min)}`, offsetMinutes };
}

/**
 * Dates as trackers write them: ISO ("2024-01-15 18:30:00", "2024-01-15T13:00:00Z"), "15 Jan 2024, 18:30",
 * "Jan 15, 2024 6:30 PM" and slash/dot dates ("15/01/2024", "01/15/2024 18:30"; `order` decides which).
 */
export function parseDateTime(raw: string | undefined, order: DateOrder = "dmy"): ParsedDateTime | null {
  if (!raw) return null;
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(.*)$/);
  if (m) return withClock(validDate(+m[1], +m[2], +m[3]), m[4]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(.*)$/);
  if (m) {
    const [a, b] = [+m[1], +m[2]];
    return withClock(order === "dmy" ? validDate(+m[3], b, a) : validDate(+m[3], a, b), m[4]);
  }
  m = s.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?,?\s+(\d{4})(.*)$/i);
  if (m) return withClock(validDate(+m[3], monthOf(m[2]), +m[1]), m[4]);
  m = s.match(/^([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(.*)$/i);
  if (m) return withClock(validDate(+m[3], monthOf(m[1]), +m[2]), m[4]);
  return null;
}

function monthOf(word: string): number {
  return MONTHS.indexOf(word.slice(0, 3).toLowerCase()) + 1;
}

function withClock(date: string | null, rest: string): ParsedDateTime | null {
  if (!date) return null;
  const clock = parseClock(rest);
  return clock ? { date, ...clock } : null;
}

/** Day-first or month-first from slash dates: decided by any first part over 12 (or second part), else null. */
export function detectDateOrder(values: string[]): DateOrder | null {
  let dmy = false;
  let mdy = false;
  for (const v of values) {
    const m = v.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-]\d{4}/);
    if (!m) continue;
    if (+m[1] > 12) dmy = true;
    if (+m[2] > 12) mdy = true;
  }
  if (dmy && !mdy) return "dmy";
  if (mdy && !dmy) return "mdy";
  return null;
}

/** "W"/"warm-up" → warmup, "D"/"dropset" → drop, "F" → failure; numbers and blanks are normal sets. */
export function parseSetType(raw: string | undefined): ImportSetType | null {
  const s = (raw ?? "").trim().toLowerCase().replace(/[^a-z]/g, "");
  if (s === "" || s === "normal" || s === "working" || s === "regular" || s === "n") return "normal";
  if (s === "w" || s === "warmup" || s === "warm") return "warmup";
  if (s === "d" || s === "drop" || s === "dropset") return "drop";
  if (s === "f" || s === "failure" || s === "fail" || s === "tofailure") return "failure";
  return null;
}

export function toKg(value: number, unit: ImportWeightUnit): number {
  return Math.round((unit === "lb" ? value * KG_PER_LB : value) * 100) / 100;
}

export function toMetres(value: number, unit: ImportDistanceUnit): number {
  const f = unit === "km" ? 1000 : unit === "mi" ? M_PER_MI : unit === "yd" ? M_PER_YD : 1;
  return Math.round(value * f * 100) / 100;
}

/** RPE stored as 5–10 in half steps; anything else is dropped (null). */
export function cleanRpe(rpe: number | null): number | null {
  if (rpe === null || !Number.isFinite(rpe)) return null;
  const r = Math.round(rpe * 2) / 2;
  return r >= 5 && r <= 10 ? r : null;
}

// ---------------------------------------------------------------------------------------------
// Rows → workouts
// ---------------------------------------------------------------------------------------------

export interface ParsedSet {
  setType: ImportSetType;
  weightKg: number | null;
  reps: number | null;
  distanceM: number | null;
  durationSeconds: number | null;
  rpe: number | null;
}

export interface ParsedExercise {
  name: string;
  notes: string | null;
  superset: string | null;
  sets: ParsedSet[];
}

export interface ParsedWorkout {
  key: string;
  name: string;
  notes: string | null;
  start: ParsedDateTime;
  end: ParsedDateTime | null;
  durationSeconds: number | null;
  exercises: ParsedExercise[];
}

export interface ParseOptions {
  /** Unit for weights when the file doesn't say (the user's choice; defaults to their profile unit). */
  weightUnit?: ImportWeightUnit;
  distanceUnit?: ImportDistanceUnit;
  dateOrder?: DateOrder;
}

export interface ParseResult {
  ok: true;
  layout: CsvLayout;
  delimiter: "," | ";" | "\t";
  workouts: ParsedWorkout[];
  /** Questions the file leaves open; the review step shows a choice for each. */
  needs: { weightUnit: boolean; distanceUnit: boolean; dateOrder: boolean };
  /** Distinct exercise names in order of first appearance, with how many sets each has. */
  exerciseNames: { name: string; sets: number }[];
  totalSets: number;
  skippedRows: number;
  duplicateSets: number;
  firstDate: string | null;
  lastDate: string | null;
}

export type ParseFailure = { ok: false; error: string };

const cleanText = (s: string | undefined) => {
  const t = (s ?? "").trim();
  return t === "" ? null : t;
};

/** Reads a whole export file into workouts (nothing is matched or converted to rows yet). */
export function parseWorkoutCsv(text: string, opts: ParseOptions = {}): ParseResult | ParseFailure {
  const clean = text.replace(/^﻿/, "");
  if (clean.trim() === "") return { ok: false, error: "That file is empty." };
  const delimiter = sniffDelimiter(clean);
  const rows = parseCsv(clean, delimiter);
  const detected = rows.length ? detectLayout(rows[0], delimiter) : null;
  if (!detected) {
    return { ok: false, error: "We couldn't find workout columns in this file. It needs at least a date, an exercise name and reps, weight, distance or time." };
  }
  const { columns: c, layout } = detected;
  const decimalComma = delimiter === ";";
  const body = rows.slice(1);
  const cell = (r: string[], f: Field) => (c[f] === undefined ? undefined : r[c[f]!]);

  const dateCol: Field = layout === "workout-sets" ? "start" : "date";
  const detectedOrder = detectDateOrder(body.map((r) => cell(r, dateCol) ?? ""));
  const hasSlashDates = body.some((r) => /^\d{1,2}[/.-]\d{1,2}[/.-]\d{4}/.test((cell(r, dateCol) ?? "").trim()));
  const order = detectedOrder ?? opts.dateOrder ?? "dmy";

  let skippedRows = 0;
  let duplicateSets = 0;
  let needsWeightUnit = false;
  let needsDistanceUnit = false;
  const workouts = new Map<string, ParsedWorkout>();
  const seen = new Set<string>();

  for (const r of body) {
    const exerciseName = cleanText(cell(r, "exercise"));
    const start = parseDateTime(cell(r, dateCol), order);
    if (!exerciseName || !start) {
      skippedRows++;
      continue;
    }
    const setIndexRaw = cleanText(cell(r, "setIndex"));
    const typeFromIndex = setIndexRaw !== null && !/^\d+$/.test(setIndexRaw) ? parseSetType(setIndexRaw) : null;
    if (setIndexRaw !== null && !/^\d+$/.test(setIndexRaw) && typeFromIndex === null) {
      skippedRows++; // e.g. rest-timer or note rows
      continue;
    }
    const typeRaw = cleanText(cell(r, "setType"));
    const setType = typeFromIndex ?? (typeRaw === null ? "normal" : parseSetType(typeRaw) ?? "normal");

    const rowWeightUnit = WEIGHT_UNIT_WORDS[(cell(r, "weightUnit") ?? "").trim().toLowerCase()] ?? null;
    const rowDistanceUnit = DISTANCE_UNIT_WORDS[(cell(r, "distanceUnit") ?? "").trim().toLowerCase()] ?? null;
    const weight = parseNumber(cell(r, "weight"), decimalComma);
    const distance = parseNumber(cell(r, "distance"), decimalComma);
    const reps = parseNumber(cell(r, "reps"), decimalComma);
    const secondsRaw = cell(r, "seconds");
    const seconds = parseDuration(secondsRaw) ?? parseNumber(secondsRaw, decimalComma);
    const wUnit = rowWeightUnit ?? detected.weightUnit;
    const dUnit = rowDistanceUnit ?? detected.distanceUnit;
    if (weight !== null && weight !== 0 && !wUnit) needsWeightUnit = true;
    if (distance !== null && distance !== 0 && !dUnit) needsDistanceUnit = true;

    const set: ParsedSet = {
      setType,
      weightKg: weight === null ? null : toKg(weight, wUnit ?? opts.weightUnit ?? "kg"),
      reps: reps === null ? null : Math.round(reps),
      distanceM: distance === null ? null : toMetres(distance, dUnit ?? opts.distanceUnit ?? "km"),
      durationSeconds: seconds === null ? null : Math.round(seconds),
      rpe: cleanRpe(parseNumber(cell(r, "rpe"), decimalComma)),
    };
    // A row with no measurement at all (e.g. 0 reps, 0 kg, nothing else) still counts as a set only if it has something.
    if (set.weightKg === null && set.reps === null && set.distanceM === null && set.durationSeconds === null) {
      skippedRows++;
      continue;
    }

    const name = layout === "workout-sets" ? (cleanText(cell(r, "workout")) ?? DEFAULT_WORKOUT_NAME) : DEFAULT_WORKOUT_NAME;
    const startKey = layout === "workout-sets" ? (cell(r, "start") ?? "").trim() : start.date;
    const key = `${startKey}\u0000${name}`;

    // Identical rows with the same set number are duplicates (a file exported or pasted twice). Without set
    // numbers, identical rows are ordinary repeated sets and are all kept.
    if (setIndexRaw !== null) {
      const dupKey = JSON.stringify([key, exerciseName, setIndexRaw, set]);
      if (seen.has(dupKey)) {
        duplicateSets++;
        continue;
      }
      seen.add(dupKey);
    }

    let w = workouts.get(key);
    if (!w) {
      w = {
        key,
        name,
        notes: cleanText(cell(r, "workoutNotes")),
        start,
        end: parseDateTime(cell(r, "end"), order),
        durationSeconds: parseDuration(cell(r, "workoutDuration")),
        exercises: [],
      };
      workouts.set(key, w);
    }
    let ex = w.exercises.find((e) => e.name === exerciseName);
    if (!ex) {
      ex = { name: exerciseName, notes: cleanText(cell(r, "exerciseNotes")), superset: cleanText(cell(r, "superset")), sets: [] };
      w.exercises.push(ex);
    }
    if (!ex.notes && c.exerciseNotes === undefined) ex.notes = cleanText(cell(r, "notes"));
    ex.sets.push(set);
  }

  const list = [...workouts.values()];
  const counts = new Map<string, number>();
  for (const w of list) for (const e of w.exercises) counts.set(e.name, (counts.get(e.name) ?? 0) + e.sets.length);
  const dates = list.map((w) => w.start.date).sort();
  if (list.length === 0) return { ok: false, error: "We found the columns but no sets we could read." };
  return {
    ok: true,
    layout,
    delimiter,
    workouts: list,
    needs: { weightUnit: needsWeightUnit, distanceUnit: needsDistanceUnit, dateOrder: hasSlashDates && detectedOrder === null },
    exerciseNames: [...counts].map(([name, sets]) => ({ name, sets })),
    totalSets: [...counts.values()].reduce((a, b) => a + b, 0),
    skippedRows,
    duplicateSets,
    firstDate: dates[0] ?? null,
    lastDate: dates[dates.length - 1] ?? null,
  };
}

// ---------------------------------------------------------------------------------------------
// Workouts → what is sent to the server
// ---------------------------------------------------------------------------------------------

export interface ImportSetInput {
  setType: ImportSetType;
  weightKg: number | null;
  reps: number | null;
  distanceM: number | null;
  durationSeconds: number | null;
  rpe: number | null;
}
export interface ImportExerciseInput {
  slug: string;
  notes: string | null;
  superset: number | null;
  sets: ImportSetInput[];
}
export interface ImportWorkoutInput {
  name: string;
  notes: string | null;
  startedAt: string;
  finishedAt: string | null;
  exercises: ImportExerciseInput[];
}

/** The instant a parsed date-time means: its own offset if it has one, else the user's zone. */
export function instantOf(dt: ParsedDateTime, timeZone: string | undefined): Date {
  if (dt.offsetMinutes !== null && dt.time) {
    const [y, m, d] = dt.date.split("-").map(Number);
    const [h, mi] = dt.time.split(":").map(Number);
    return new Date(Date.UTC(y, m - 1, d, h, mi) - dt.offsetMinutes * 60_000);
  }
  return zonedToUtc(dt.date, dt.time ?? DATE_ONLY_TIME, timeZone);
}

export interface PayloadSummary {
  workouts: ImportWorkoutInput[];
  /** Sets left out: their exercise was skipped, or past the per-exercise / per-workout limits. */
  skippedSets: number;
  skippedExercises: number;
  skippedWorkouts: number;
}

/**
 * Applies the user's exercise choices: `slugFor(name)` gives a slug, or null to skip that exercise. Exercises
 * that map to the same slug in one workout are merged (a workout lists each exercise once), and the per-workout
 * limits are applied here so the counts shown before importing are the real ones.
 */
export function buildImportPayload(parsed: ParsedWorkout[], slugFor: (name: string) => string | null, timeZone: string | undefined): PayloadSummary {
  let skippedSets = 0;
  let skippedExercises = 0;
  let skippedWorkouts = 0;
  const workouts: ImportWorkoutInput[] = [];
  for (const w of parsed) {
    const merged: { slug: string; notes: string | null; supersetKey: string | null; sets: ImportSetInput[] }[] = [];
    for (const e of w.exercises) {
      const slug = slugFor(e.name);
      if (!slug) {
        skippedSets += e.sets.length;
        continue;
      }
      const into = merged.find((m) => m.slug === slug);
      if (into) into.sets.push(...e.sets);
      else merged.push({ slug, notes: e.notes, supersetKey: e.superset, sets: [...e.sets] });
    }
    for (const m of merged.splice(MAX_EXERCISES_PER_WORKOUT)) {
      skippedExercises++;
      skippedSets += m.sets.length;
    }
    for (const m of merged) skippedSets += m.sets.splice(MAX_SETS_PER_EXERCISE).length;
    if (merged.length === 0) {
      skippedWorkouts++;
      continue;
    }
    // Superset ids become groups 1, 2, … within the workout; a group needs at least two exercises.
    const groupCount = new Map<string, number>();
    for (const m of merged) if (m.supersetKey) groupCount.set(m.supersetKey, (groupCount.get(m.supersetKey) ?? 0) + 1);
    const groupIds = new Map<string, number>();
    for (const [k, n] of groupCount) if (n >= 2 && groupIds.size < 15) groupIds.set(k, groupIds.size + 1);

    const startedAt = instantOf(w.start, timeZone);
    let finishedAt: Date | null = w.end?.time ? instantOf(w.end, timeZone) : null;
    if (!finishedAt && w.durationSeconds) finishedAt = new Date(startedAt.getTime() + w.durationSeconds * 1000);
    if (finishedAt && (finishedAt < startedAt || finishedAt.getTime() - startedAt.getTime() > MAX_DURATION_SECONDS * 1000)) finishedAt = null;

    workouts.push({
      name: w.name.trim().slice(0, WORKOUT_NAME_MAX).trim() || DEFAULT_WORKOUT_NAME,
      notes: w.notes ? w.notes.slice(0, WORKOUT_NOTES_MAX) : null,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt ? finishedAt.toISOString() : null,
      exercises: merged.map((m) => ({
        slug: m.slug,
        notes: m.notes ? m.notes.slice(0, EXERCISE_NOTES_MAX) : null,
        superset: m.supersetKey ? (groupIds.get(m.supersetKey) ?? null) : null,
        sets: m.sets,
      })),
    });
  }
  return { workouts, skippedSets, skippedExercises, skippedWorkouts };
}

export const countSets = (w: ImportWorkoutInput) => w.exercises.reduce((n, e) => n + e.sets.length, 0);

/** Splits workouts into server calls of at most `maxWorkouts` workouts and `maxSets` sets each. */
export function chunkWorkouts<T extends ImportWorkoutInput>(workouts: T[], maxWorkouts = MAX_WORKOUTS_PER_BATCH, maxSets = MAX_SETS_PER_BATCH): T[][] {
  const batches: T[][] = [];
  let current: T[] = [];
  let sets = 0;
  for (const w of workouts) {
    const n = countSets(w);
    if (current.length && (current.length >= maxWorkouts || sets + n > maxSets)) {
      batches.push(current);
      current = [];
      sets = 0;
    }
    current.push(w);
    sets += n;
  }
  if (current.length) batches.push(current);
  return batches;
}

// ---------------------------------------------------------------------------------------------
// Server side: validated input → database rows
// ---------------------------------------------------------------------------------------------

export interface ImportRowsContext {
  userId: string;
  batchId: string;
  timeZone: string | undefined;
  now: Date;
  /** Tracking type of every exercise the user can see, read from the database. */
  types: Map<string, TrackingType>;
  /** `existingKey(startedAt, name)` of workouts already there, so a retried or repeated import adds nothing twice. */
  existing: Set<string>;
  newId: () => string;
}

export const existingKey = (startedAt: string, name: string) => `${Date.parse(startedAt)}|${name}`;

export interface ImportCounts {
  workouts: number;
  sets: number;
  /** Already in your history (same start time and name). */
  alreadyThere: number;
  /** Starting in the future. */
  future: number;
  /** Sets whose values don't fit the exercise (e.g. no reps for a reps exercise), or unknown exercises. */
  invalidSets: number;
}

export interface ImportRows {
  logs: {
    id: string;
    user_id: string;
    name: string;
    notes: string | null;
    performed_on: string;
    started_at: string;
    finished_at: string;
    duration_seconds: number | null;
    import_batch: string;
  }[];
  exercises: {
    user_id: string;
    workout_log_id: string;
    position: number;
    exercise_slug: string;
    target_sets: number;
    superset_group: number | null;
    notes: string | null;
  }[];
  sets: {
    user_id: string;
    workout_log_id: string;
    exercise_slug: string;
    position: number;
    set_number: number;
    set_type: ImportSetType;
    weight_kg: number | null;
    reps: number | null;
    duration_seconds: number | null;
    distance_m: number | null;
    rpe: number | null;
    /** The workout's start (plus a second per set): history and "previous" are ordered by when sets were logged. */
    created_at: string;
  }[];
  counts: ImportCounts;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** One set's values cleaned for its exercise's tracking type, or null if they can't be stored. */
export function cleanSetValues(type: TrackingType, s: ImportSetInput): { weightKg: number | null; reps: number | null; durationSeconds: number | null; distanceM: number | null } | null {
  const f = TRACKING_FIELDS[type];
  let weight = s.weightKg;
  if (weight !== null && weight < 0) {
    if (f.weight !== "assist") return null;
    weight = -weight; // some apps write assistance as a negative weight
  }
  // A weight exercise logged without a weight (bodyweight on a weight lift) is stored as 0 kg.
  if (f.weight === "load" && weight === null && (s.reps !== null || s.distanceM !== null)) weight = 0;
  const checked = checkSetValues(type, {
    weightKg: weight === null ? null : round2(weight),
    reps: s.reps === null ? null : Math.round(s.reps),
    durationSeconds: s.durationSeconds === null ? null : Math.round(s.durationSeconds),
    distanceM: s.distanceM === null ? null : round2(s.distanceM),
  });
  if (!checked.ok) return null;
  const v = checked.values;
  if (v.weightKg !== null && (v.weightKg < 0 || v.weightKg > 1000)) return null;
  if (v.reps !== null && (v.reps < 0 || v.reps > 100)) return null;
  if (v.durationSeconds !== null && (v.durationSeconds < 0 || v.durationSeconds > MAX_DURATION_SECONDS)) return null;
  if (v.distanceM !== null && (v.distanceM < 0 || v.distanceM > 1_000_000)) return null;
  if (v.reps === null && v.durationSeconds === null && v.distanceM === null) return null;
  return v;
}

/** How many sets will be stored and how many don't fit their exercise's tracking type (for the preview). */
export function countFittingSets(workouts: ImportWorkoutInput[], typeOf: (slug: string) => TrackingType | undefined): { fit: number; unfit: number } {
  let fit = 0;
  let unfit = 0;
  for (const w of workouts)
    for (const e of w.exercises) {
      const type = typeOf(e.slug);
      for (const s of e.sets) {
        if (type && cleanSetValues(type, s)) fit++;
        else unfit++;
      }
    }
  return { fit, unfit };
}

/**
 * Turns one validated batch into finished workouts with their exercises and sets. Every number is
 * recomputed here: dates from the start time in the user's zone, durations from the times, set values from
 * the exercise's tracking type in the database.
 */
export function buildImportRows(workouts: ImportWorkoutInput[], ctx: ImportRowsContext): ImportRows {
  const rows: ImportRows = { logs: [], exercises: [], sets: [], counts: { workouts: 0, sets: 0, alreadyThere: 0, future: 0, invalidSets: 0 } };
  const inThisBatch = new Set<string>();
  for (const w of workouts) {
    const started = new Date(w.startedAt);
    const name = w.name.trim().slice(0, WORKOUT_NAME_MAX).trim() || DEFAULT_WORKOUT_NAME;
    if (started.getTime() > ctx.now.getTime() + 60_000) {
      rows.counts.future++;
      continue;
    }
    const key = existingKey(started.toISOString(), name);
    if (ctx.existing.has(key) || inThisBatch.has(key)) {
      rows.counts.alreadyThere++;
      continue;
    }
    let finished = w.finishedAt ? new Date(w.finishedAt) : null;
    if (finished && (finished < started || finished.getTime() - started.getTime() > MAX_DURATION_SECONDS * 1000)) finished = null;

    const logId = ctx.newId();
    const exRows: ImportRows["exercises"] = [];
    const setRows: ImportRows["sets"] = [];
    const seenSlugs = new Set<string>();
    for (const e of w.exercises) {
      const type = ctx.types.get(e.slug);
      if (!type || seenSlugs.has(e.slug) || exRows.length >= MAX_EXERCISES_PER_WORKOUT) {
        rows.counts.invalidSets += e.sets.length;
        continue;
      }
      const position = exRows.length + 1;
      let n = 0;
      for (const s of e.sets) {
        const v = n < MAX_SETS_PER_EXERCISE ? cleanSetValues(type, s) : null;
        if (!v) {
          rows.counts.invalidSets++;
          continue;
        }
        n++;
        setRows.push({
          user_id: ctx.userId,
          workout_log_id: logId,
          exercise_slug: e.slug,
          position,
          set_number: n,
          set_type: s.setType,
          weight_kg: v.weightKg,
          reps: v.reps,
          duration_seconds: v.durationSeconds,
          distance_m: v.distanceM,
          rpe: TRACKING_FIELDS[type].reps ? cleanRpe(s.rpe) : null,
          created_at: new Date(started.getTime() + setRows.length * 1000).toISOString(),
        });
      }
      if (n === 0) continue;
      seenSlugs.add(e.slug);
      exRows.push({
        user_id: ctx.userId,
        workout_log_id: logId,
        position,
        exercise_slug: e.slug,
        target_sets: n,
        superset_group: e.superset !== null && e.superset >= 1 && e.superset <= 15 ? e.superset : null,
        notes: e.notes ? e.notes.slice(0, EXERCISE_NOTES_MAX) : null,
      });
    }
    if (exRows.length === 0) continue; // every set was invalid (already counted)
    // Groups used by a single exercise aren't supersets.
    const groupUse = new Map<number, number>();
    for (const x of exRows) if (x.superset_group) groupUse.set(x.superset_group, (groupUse.get(x.superset_group) ?? 0) + 1);
    for (const x of exRows) if (x.superset_group && (groupUse.get(x.superset_group) ?? 0) < 2) x.superset_group = null;

    inThisBatch.add(key);
    rows.logs.push({
      id: logId,
      user_id: ctx.userId,
      name,
      notes: w.notes ? w.notes.slice(0, WORKOUT_NOTES_MAX) : null,
      performed_on: localParts(started, ctx.timeZone).date,
      started_at: started.toISOString(),
      finished_at: (finished ?? started).toISOString(),
      duration_seconds: finished ? Math.round((finished.getTime() - started.getTime()) / 1000) : null,
      import_batch: ctx.batchId,
    });
    rows.exercises.push(...exRows);
    rows.sets.push(...setRows);
    rows.counts.workouts++;
    rows.counts.sets += setRows.length;
  }
  return rows;
}

// ---------------------------------------------------------------------------------------------
// Earlier imports (for "Undo" on the import page)
// ---------------------------------------------------------------------------------------------

export interface ImportBatchSummary {
  batchId: string;
  workouts: number;
  firstDate: string;
  lastDate: string;
  /** When the import ran (the newest created_at of its workouts). */
  importedAt: string;
}

/** Groups imported workout rows by batch, newest import first. */
export function summariseImportBatches(rows: { import_batch: string | null; performed_on: string; created_at: string }[]): ImportBatchSummary[] {
  const byBatch = new Map<string, ImportBatchSummary>();
  for (const r of rows) {
    if (!r.import_batch) continue;
    const b = byBatch.get(r.import_batch);
    if (!b) {
      byBatch.set(r.import_batch, { batchId: r.import_batch, workouts: 1, firstDate: r.performed_on, lastDate: r.performed_on, importedAt: r.created_at });
      continue;
    }
    b.workouts++;
    if (r.performed_on < b.firstDate) b.firstDate = r.performed_on;
    if (r.performed_on > b.lastDate) b.lastDate = r.performed_on;
    if (r.created_at > b.importedAt) b.importedAt = r.created_at;
  }
  return [...byBatch.values()].sort((a, b) => (a.importedAt < b.importedAt ? 1 : -1));
}
