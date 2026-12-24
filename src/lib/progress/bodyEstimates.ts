import type { Sex } from "@/lib/nutrition/types";
import { ADULT_AGE } from "@/lib/validation/profile";
import type { LengthUnit, MeasurementRow } from "./measurements";

/**
 * Body estimates from data already logged (Progress → Body): US Navy body fat, BMI with the adult healthy-weight range,
 * and FFMI. All inputs in cm / kg as stored. Results are estimates: never clamped, low values are flagged, and under-18s
 * get no adult range or FFMI.
 */

/** Adult BMI healthy range (WHO). */
export const BMI_HEALTHY = [18.5, 24.9] as const;
/** Below these, a body-fat result is flagged as under the usual healthy range (essential fat sits just under them). */
export const LOW_BODY_FAT: Record<Sex, number> = { male: 6, female: 14 };

const round1 = (n: number) => Math.round(n * 10) / 10;
const ok = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;

/**
 * US Navy circumference method (Hodgdon & Beckett 1984). Lengths all in `unit`; the inch equations are the original,
 * the cm ones the published SI form. Returns null when the inputs can't give a number (missing, or waist not above neck).
 */
export function navyBodyFat(i: { sex: Sex; height: number; waist: number; neck: number; hips?: number | null; unit: LengthUnit }): number | null {
  if (!ok(i.height) || !ok(i.waist) || !ok(i.neck)) return null;
  const L = Math.log10;
  if (i.sex === "male") {
    const d = i.waist - i.neck;
    if (d <= 0) return null;
    return i.unit === "in" ? 86.01 * L(d) - 70.041 * L(i.height) + 36.76 : 495 / (1.0324 - 0.19077 * L(d) + 0.15456 * L(i.height)) - 450;
  }
  if (!ok(i.hips)) return null;
  const d = i.waist + i.hips - i.neck;
  if (d <= 0) return null;
  return i.unit === "in" ? 163.205 * L(d) - 97.684 * L(i.height) - 78.387 : 495 / (1.29579 - 0.35004 * L(d) + 0.221 * L(i.height)) - 450;
}

export function bmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return weightKg / (m * m);
}

/** Weights (kg) at the ends of the adult healthy BMI range for this height. */
export function healthyWeightRange(heightCm: number): [number, number] {
  const m2 = (heightCm / 100) ** 2;
  return [BMI_HEALTHY[0] * m2, BMI_HEALTHY[1] * m2];
}

/** Fat-free mass index; `normalized` adjusts to 1.8 m (Kouri et al. 1995: + 6.1 × (1.8 − height m)). */
export function ffmi(weightKg: number, heightCm: number, bodyFatPct: number): { leanKg: number; ffmi: number; normalized: number } {
  const m = heightCm / 100;
  const leanKg = weightKg * (1 - bodyFatPct / 100);
  const value = leanKg / (m * m);
  return { leanKg, ffmi: value, normalized: value + 6.1 * (1.8 - m) };
}

export type NavyNeed = "height" | "sex" | "waist" | "neck" | "hips";
export type BodyEstimateInput = {
  sex: Sex | null;
  heightCm: number | null;
  /** Null when the date of birth is unknown (treated as an adult). */
  ageYears: number | null;
  weighIns: readonly { date: string; weightKg: number; bodyFatPct: number | null }[];
  measurements: readonly MeasurementRow[];
};

export type NavyResult =
  | { status: "ok"; date: string; pct: number; low: boolean; adult: boolean }
  | { status: "missing"; need: NavyNeed[] }
  /** Every needed site has been measured, but never all on one day. */
  | { status: "same-day" }
  /** The latest complete day can't give a number (waist not above neck): check the tape. */
  | { status: "invalid"; date: string };
export type BmiResult =
  | { status: "ok"; bmi: number; weightDate: string; adult: boolean; healthyKg: [number, number] | null; band: "below" | "healthy" | "above" | null }
  | { status: "missing"; need: ("height" | "weight")[] };
export type FfmiResult =
  | { status: "ok"; ffmi: number; normalized: number; leanKg: number; bodyFatPct: number; source: "navy" | "entered"; date: string; doubtful: boolean }
  | { status: "missing"; need: ("height" | "weight" | "bodyFat")[] }
  | { status: "minor" };
export type BodyEstimates = {
  navy: NavyResult;
  bmi: BmiResult;
  ffmi: FfmiResult;
  /** Navy estimate per complete measurement day, oldest first. */
  trend: { date: string; pct: number }[];
  /** The women's equation also needs hips. */
  usesHips: boolean;
};

export function bodyEstimates(input: BodyEstimateInput): BodyEstimates {
  const adult = input.ageYears === null || input.ageYears >= ADULT_AGE;
  const height = ok(input.heightCm) ? input.heightCm : null;
  const sex = input.sex === "male" || input.sex === "female" ? input.sex : null;
  const rows = [...input.measurements].sort((a, b) => a.date.localeCompare(b.date));
  const weighIns = [...input.weighIns].filter((w) => ok(w.weightKg)).sort((a, b) => a.date.localeCompare(b.date));

  // Navy: every day with all the needed sites gives one point; the latest is the estimate.
  let navy: NavyResult;
  const trend: { date: string; pct: number }[] = [];
  if (!height || !sex) {
    navy = { status: "missing", need: [...(height ? [] : ["height" as const]), ...(sex ? [] : ["sex" as const])] };
  } else {
    const sites: ("waist" | "neck" | "hips")[] = sex === "female" ? ["waist", "neck", "hips"] : ["waist", "neck"];
    const complete = rows.filter((r) => sites.every((s) => ok(r[s])));
    let lastInvalid: string | null = null;
    for (const r of complete) {
      const pct = navyBodyFat({ sex, height, waist: r.waist!, neck: r.neck!, hips: r.hips, unit: "cm" });
      if (pct === null) lastInvalid = r.date;
      else {
        trend.push({ date: r.date, pct: round1(pct) });
        lastInvalid = null;
      }
    }
    const last = trend[trend.length - 1];
    if (lastInvalid) navy = { status: "invalid", date: lastInvalid };
    else if (last) navy = { status: "ok", date: last.date, pct: last.pct, low: last.pct < LOW_BODY_FAT[sex], adult };
    else {
      const need = sites.filter((s) => !rows.some((r) => ok(r[s])));
      navy = need.length ? { status: "missing", need } : { status: "same-day" };
    }
  }

  const latestWeight = weighIns[weighIns.length - 1] ?? null;
  let bmiResult: BmiResult;
  if (!height || !latestWeight) {
    bmiResult = { status: "missing", need: [...(height ? [] : ["height" as const]), ...(latestWeight ? [] : ["weight" as const])] };
  } else {
    const value = round1(bmi(latestWeight.weightKg, height));
    const [lo, hi] = healthyWeightRange(height);
    bmiResult = {
      status: "ok",
      bmi: value,
      weightDate: latestWeight.date,
      adult,
      healthyKg: adult ? [round1(lo), round1(hi)] : null,
      band: adult ? (value < BMI_HEALTHY[0] ? "below" : value > BMI_HEALTHY[1] ? "above" : "healthy") : null,
    };
  }

  // FFMI: the newest body-fat number, the Navy estimate (with the latest weight) or one entered on a weigh-in (with its weight).
  let ffmiResult: FfmiResult;
  const entered = [...weighIns].reverse().find((w) => ok(w.bodyFatPct) && w.bodyFatPct! < 100) ?? null;
  if (!adult) ffmiResult = { status: "minor" };
  else if (!height) ffmiResult = { status: "missing", need: ["height"] };
  else if (!latestWeight) ffmiResult = { status: "missing", need: ["weight"] };
  else {
    const navyOk = navy.status === "ok" ? navy : null;
    const useEntered = entered && (!navyOk || entered.date >= navyOk.date);
    const pick = useEntered
      ? { pct: entered.bodyFatPct!, weightKg: entered.weightKg, source: "entered" as const, date: entered.date }
      : navyOk
        ? { pct: navyOk.pct, weightKg: latestWeight.weightKg, source: "navy" as const, date: navyOk.date }
        : null;
    if (!pick) ffmiResult = { status: "missing", need: ["bodyFat"] };
    else {
      const r = ffmi(pick.weightKg, height, pick.pct);
      ffmiResult = {
        status: "ok",
        ffmi: round1(r.ffmi),
        normalized: round1(r.normalized),
        leanKg: round1(r.leanKg),
        bodyFatPct: pick.pct,
        source: pick.source,
        date: pick.date,
        // Under 2 % no body can be: the FFMI is shown but marked, so the tape gets checked.
        doubtful: pick.pct < 2,
      };
    }
  }

  return { navy, bmi: bmiResult, ffmi: ffmiResult, trend, usesHips: sex === "female" };
}
