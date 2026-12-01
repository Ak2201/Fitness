import { displayWeight, formatDuration, formatNumber, parseDuration, weightInputToKg, distanceInputToM, type Units } from "@/lib/units";
import type { SetType } from "./records";
import { emptyRoutineSet, hasTargetValues, type RoutineSet } from "./routines";
import { distanceInputText, formatSet, TRACKING_FIELDS, type TrackingType } from "./tracking";

/**
 * The routine editor's set rows: text as typed (in the user's units) ⇄ stored routine sets (kg, m, s).
 * Reps take either a fixed number ("8") or a range ("8-12"); empty boxes mean "decide when I start"
 * (progression from last time).
 */
export interface SetText {
  type: SetType;
  weight: string;
  reps: string;
  duration: string;
  distance: string;
}

export function setToText(type: TrackingType, s: RoutineSet, units: Units): SetText {
  const f = TRACKING_FIELDS[type];
  const reps = !f.reps ? "" : s.reps !== null ? String(s.reps) : s.repMin !== null && s.repMax !== null ? `${s.repMin}-${s.repMax}` : "";
  return {
    type: s.type,
    weight: f.weight && s.weightKg !== null ? formatNumber(displayWeight(s.weightKg, units.weight)) : "",
    reps,
    duration: f.duration && s.durationSeconds !== null ? formatDuration(s.durationSeconds) : "",
    distance: f.distance ? distanceInputText(s.distanceM, type, units) : "",
  };
}

const num = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));

export type SetParse = { ok: true; set: RoutineSet } | { ok: false; error: string };

export function textToSet(type: TrackingType, t: SetText, units: Units): SetParse {
  const f = TRACKING_FIELDS[type];
  const out = emptyRoutineSet(t.type);
  if (f.weight && t.weight.trim()) {
    const n = num(t.weight);
    if (n === null || n < 0) return { ok: false, error: "Enter a weight like 60" };
    out.weightKg = weightInputToKg(n, units.weight);
  }
  if (f.reps && t.reps.trim()) {
    const range = /^\s*(\d{1,2})\s*[-–]\s*(\d{1,2})\s*$/.exec(t.reps);
    if (range) {
      const [a, b] = [Number(range[1]), Number(range[2])];
      if (a < 1 || b > 50 || a > b) return { ok: false, error: "Use a rep range like 8-12 (1 to 50)" };
      out.repMin = a;
      out.repMax = b;
    } else if (/^\s*\d{1,3}\s*$/.test(t.reps) && Number(t.reps) <= 100) {
      out.reps = Number(t.reps);
    } else return { ok: false, error: "Enter reps like 8, or a range like 8-12" };
  }
  if (f.duration && t.duration.trim()) {
    const d = parseDuration(t.duration);
    if (d === null) return { ok: false, error: "Enter a time like 1:30" };
    out.durationSeconds = d;
  }
  if (f.distance && t.distance.trim()) {
    const n = num(t.distance);
    if (n === null || n < 0) return { ok: false, error: "Enter a distance like 5" };
    out.distanceM = distanceInputToM(n, units.distance, f.distance);
  }
  return { ok: true, set: out };
}

/** How a routine set reads on its own: "60 kg × 8", "8–12 reps", "1:00", or "Auto" (decided when started). */
export function describeRoutineSet(type: TrackingType, s: RoutineSet, units: Units): string {
  const range = s.repMin !== null && s.repMax !== null ? (s.repMin === s.repMax ? `${s.repMin} reps` : `${s.repMin}–${s.repMax} reps`) : null;
  if (!hasTargetValues(s)) return range ?? "Auto";
  const f = TRACKING_FIELDS[type];
  if (f.reps && s.reps === null) {
    const sign = f.weight === "added" ? "+" : f.weight === "assist" ? "−" : "";
    const w = f.weight && s.weightKg !== null ? `${sign}${formatNumber(displayWeight(s.weightKg, units.weight))} ${units.weight}` : "";
    return [w, range].filter(Boolean).join(" × ") || "Auto";
  }
  return formatSet(type, s, units);
}
