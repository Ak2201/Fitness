import {
  displayDistance,
  displayWeight,
  distanceLabel,
  formatDistance,
  formatDuration,
  formatNumber,
  type DistanceScale,
  type Units,
} from "@/lib/units";

/**
 * How an exercise is measured. Decides which inputs the logger shows, what "previous" and targets
 * look like, and which records, volume and progression rules apply.
 */
export const TRACKING_TYPES = [
  "weight_reps",
  "bodyweight_reps",
  "weighted_bodyweight",
  "assisted_bodyweight",
  "duration",
  "distance_duration",
  "weight_distance",
] as const;
export type TrackingType = (typeof TRACKING_TYPES)[number];

export const TRACKING_LABELS: Record<TrackingType, { name: string; example: string }> = {
  weight_reps: { name: "Weight and reps", example: "Bench press, curls" },
  bodyweight_reps: { name: "Reps only", example: "Push-ups, sit-ups" },
  weighted_bodyweight: { name: "Reps with added weight", example: "Weighted dips, weighted pull-ups" },
  assisted_bodyweight: { name: "Reps with assistance", example: "Assisted pull-ups (lower is better)" },
  duration: { name: "Time", example: "Plank, dead hang" },
  distance_duration: { name: "Distance and time", example: "Running, rowing, cycling" },
  weight_distance: { name: "Weight and distance", example: "Farmer's carry, sled push" },
};

export interface TrackingFields {
  /** load = weight lifted; added = extra weight on bodyweight; assist = machine/band help (lower is better). */
  weight: "load" | "added" | "assist" | null;
  reps: boolean;
  duration: boolean;
  distance: DistanceScale | null;
}

export const TRACKING_FIELDS: Record<TrackingType, TrackingFields> = {
  weight_reps: { weight: "load", reps: true, duration: false, distance: null },
  bodyweight_reps: { weight: null, reps: true, duration: false, distance: null },
  weighted_bodyweight: { weight: "added", reps: true, duration: false, distance: null },
  assisted_bodyweight: { weight: "assist", reps: true, duration: false, distance: null },
  duration: { weight: null, reps: false, duration: true, distance: null },
  distance_duration: { weight: null, reps: false, duration: true, distance: "long" },
  weight_distance: { weight: "load", reps: false, duration: false, distance: "short" },
};

export function asTrackingType(raw: unknown): TrackingType {
  return TRACKING_TYPES.includes(raw as TrackingType) ? (raw as TrackingType) : "weight_reps";
}

/** Estimated 1RM only makes sense for a weight lifted for reps. */
export const usesE1RM = (t: TrackingType) => t === "weight_reps";
/** Volume (weight × reps) counts for lifts with a load: plain lifts and added weight. */
export const countsVolume = (t: TrackingType) => t === "weight_reps" || t === "weighted_bodyweight";

export interface SetValues {
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  distanceM: number | null;
}

/** Keeps only the values this type uses; everything else becomes null. */
export function keepFieldsFor(type: TrackingType, v: Partial<SetValues>): SetValues {
  const f = TRACKING_FIELDS[type];
  const n = (x: number | null | undefined) => (x === undefined || x === null || !Number.isFinite(x) ? null : x);
  return {
    weightKg: f.weight ? n(v.weightKg) : null,
    reps: f.reps ? n(v.reps) : null,
    durationSeconds: f.duration ? n(v.durationSeconds) : null,
    distanceM: f.distance ? n(v.distanceM) : null,
  };
}

/** weight × reps for volume types, else 0. */
export function setVolumeKg(type: TrackingType, v: Partial<SetValues>): number {
  return countsVolume(type) ? (v.weightKg ?? 0) * (v.reps ?? 0) : 0;
}

/** A set that was actually done (not a 0-rep / 0-second placeholder). */
export function isPerformed(type: TrackingType, v: Partial<SetValues>): boolean {
  const f = TRACKING_FIELDS[type];
  if (f.reps) return (v.reps ?? 0) > 0;
  if (type === "distance_duration") return (v.distanceM ?? 0) > 0 || (v.durationSeconds ?? 0) > 0;
  if (f.duration) return (v.durationSeconds ?? 0) > 0;
  return (v.distanceM ?? 0) > 0;
}

/** Column header for the weight input: "kg", "+kg", "−lb". */
export function weightColumn(type: TrackingType, units: Units): string {
  const w = TRACKING_FIELDS[type].weight;
  return w === "added" ? `+${units.weight}` : w === "assist" ? `−${units.weight}` : units.weight;
}

const w = (kg: number, units: Units) => formatNumber(displayWeight(kg, units.weight));

/**
 * One set as text. compact (the logger's "Previous" column) leaves out the weight unit:
 * "60 × 8", "12 reps", "+10 × 8", "−20 × 8", "1:30", "5 km · 25:00", "40 kg · 50 m".
 */
export function formatSet(type: TrackingType, v: Partial<SetValues>, units: Units, opts: { compact?: boolean } = {}): string {
  const unit = opts.compact ? "" : ` ${units.weight}`;
  const f = TRACKING_FIELDS[type];
  const reps = v.reps ?? 0;
  switch (type) {
    case "weight_reps":
      return `${w(v.weightKg ?? 0, units)}${unit} × ${reps}`;
    case "bodyweight_reps":
      return `${reps} ${reps === 1 ? "rep" : "reps"}`;
    case "weighted_bodyweight":
      return (v.weightKg ?? 0) > 0 ? `+${w(v.weightKg!, units)}${unit} × ${reps}` : `${reps} ${reps === 1 ? "rep" : "reps"}`;
    case "assisted_bodyweight":
      return (v.weightKg ?? 0) > 0 ? `−${w(v.weightKg!, units)}${unit} × ${reps}` : `${reps} ${reps === 1 ? "rep" : "reps"}`;
    case "duration":
      return formatDuration(v.durationSeconds ?? 0);
    case "distance_duration": {
      const parts = [];
      if ((v.distanceM ?? 0) > 0) parts.push(formatDistance(v.distanceM!, units.distance, "long"));
      if ((v.durationSeconds ?? 0) > 0) parts.push(formatDuration(v.durationSeconds!));
      return parts.join(" · ") || "–";
    }
    case "weight_distance":
      return `${w(v.weightKg ?? 0, units)} ${units.weight} · ${formatDistance(v.distanceM ?? 0, units.distance, f.distance ?? "short")}`;
  }
}

/** The distance input's unit label for this type ("km", "mi", "m", "yd"), or null. */
export function distanceColumn(type: TrackingType, units: Units): string | null {
  const scale = TRACKING_FIELDS[type].distance;
  return scale ? distanceLabel(units.distance, scale) : null;
}

/** Stored metres → input text in the user's unit. */
export function distanceInputText(m: number | null, type: TrackingType, units: Units): string {
  const scale = TRACKING_FIELDS[type].distance;
  return m === null || !scale ? "" : formatNumber(displayDistance(m, units.distance, scale));
}
