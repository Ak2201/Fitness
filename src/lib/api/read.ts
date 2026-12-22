import { z } from "zod";

/**
 * Read API on personal tokens (GET /api/v1/*). Pure rules: which kinds exist, how ?from/?to become a
 * date range, how database error codes become HTTP statuses, and the shape of every response.
 * Values are as stored: weight in kg, distance in metres, durations in seconds/minutes, energy in kcal.
 */

/** URL path segment → `api_read` kind. */
export const API_KINDS = { workouts: "workouts", "body-weight": "body_weight", nutrition: "nutrition", activity: "activity" } as const;
export type ApiPath = keyof typeof API_KINDS;
export type ApiKind = (typeof API_KINDS)[ApiPath];

export const DEFAULT_DAYS = 30;
/** Longest range, both ends included. The database allows one day more, so this is the tighter rule. */
export const MAX_DAYS = 366;
export const API_RATE_LIMIT_PER_HOUR = 120;

const DAY_MS = 86_400_000;
const toMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => fromMs(toMs(d) + n * DAY_MS);

/** A real calendar date written YYYY-MM-DD (2026-02-30 is refused, not rolled over). */
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Dates must look like YYYY-MM-DD.")
  .refine((d) => !Number.isNaN(toMs(d)) && fromMs(toMs(d)) === d, "That date doesn't exist.");

const rangeQuery = z.object({
  from: z.preprocess((v) => (v === "" || v === null ? undefined : v), isoDate.optional()),
  to: z.preprocess((v) => (v === "" || v === null ? undefined : v), isoDate.optional()),
});

export type RangeResult = { ok: true; from: string; to: string } | { ok: false; error: string };

/**
 * Turns ?from and ?to into an inclusive range. Neither: the last 30 days up to `today`. Only `to`: the 30 days
 * up to it. Only `from`: from it to `today`. The range must run forwards and cover at most 366 days.
 */
export function parseRange(query: { from?: string | null; to?: string | null }, today: string): RangeResult {
  const parsed = rangeQuery.safeParse(query);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the dates." };
  const to = parsed.data.to ?? today;
  const from = parsed.data.from ?? (parsed.data.to ? addDays(to, -(DEFAULT_DAYS - 1)) : addDays(today, -(DEFAULT_DAYS - 1)));
  if (toMs(to) < toMs(from)) return { ok: false, error: "'from' must be on or before 'to'." };
  const days = (toMs(to) - toMs(from)) / DAY_MS + 1;
  if (days > MAX_DAYS) return { ok: false, error: `A range can cover at most ${MAX_DAYS} days.` };
  return { ok: true, from, to };
}

export type ApiError = { status: 400 | 401 | 403 | 429 | 500; message: string };

/** Maps a database error code (never PostgREST's HTTP status, which differs for anon callers) to a reply. */
export function apiErrorFor(error: { code?: string; message?: string } | null | undefined): ApiError {
  switch (error?.code) {
    case "28000":
      return { status: 401, message: "This key isn't valid. Make a new one under More → Shortcuts." };
    case "42501":
      return { status: 403, message: "This key can't read data. Make a key with “Can read my data” switched on." };
    case "53400":
      return { status: 429, message: `Too many requests with this key (limit ${API_RATE_LIMIT_PER_HOUR} an hour). Try again later.` };
    case "22023":
      return { status: 400, message: `Check the dates: a range can cover at most ${MAX_DAYS} days.` };
    default:
      return { status: 500, message: "Something went wrong. Please try again." };
  }
}

const num = z.number().nullable();
const day = z.string();

export const workoutSetSchema = z.object({
  exercise: z.string(),
  position: z.number().int(),
  set: z.number().int(),
  type: z.string(),
  weightKg: num,
  reps: num,
  rpe: num,
  seconds: num,
  metres: num,
});
export const workoutSchema = z.object({
  id: z.string(),
  name: z.string(),
  date: day,
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  place: z.string().nullable(),
  sets: z.array(workoutSetSchema),
});
export const bodyWeightSchema = z.object({ date: day, weightKg: z.number(), bodyFatPct: num });
export const nutritionSchema = z.object({ date: day, kcal: num, proteinG: num, carbsG: num, fatG: num });
export const activitySchema = z.object({
  date: day,
  type: z.string(),
  name: z.string().nullable(),
  minutes: num,
  kcal: num,
  estimated: z.boolean().nullable(),
  source: z.string().nullable(),
});

const ROW_SCHEMAS = {
  workouts: workoutSchema,
  body_weight: bodyWeightSchema,
  nutrition: nutritionSchema,
  activity: activitySchema,
} satisfies Record<ApiKind, z.ZodType>;

const PATH_OF: Record<ApiKind, ApiPath> = { workouts: "workouts", body_weight: "body-weight", nutrition: "nutrition", activity: "activity" };

export const API_UNITS = { weight: "kg", distance: "metres", duration: "seconds", energy: "kcal" } as const;

/** Every successful response: the range asked for, the units, and the rows. */
export const readResponseSchema = z.object({
  kind: z.enum(["workouts", "body-weight", "nutrition", "activity"]),
  from: day,
  to: day,
  units: z.object({ weight: z.literal("kg"), distance: z.literal("metres"), duration: z.literal("seconds"), energy: z.literal("kcal") }),
  count: z.number().int().nonnegative(),
  data: z.array(z.unknown()),
});
export type ReadResponse = z.infer<typeof readResponseSchema>;

/**
 * Checks the rows `api_read` returned against the documented shape (unknown fields are dropped) and wraps them.
 * A mismatch is reported without the offending values, so callers can log a fixed message.
 */
export function shapeReadResponse(
  kind: ApiKind,
  range: { from: string; to: string },
  data: unknown,
): { ok: true; body: ReadResponse } | { ok: false } {
  const rows = z.array(ROW_SCHEMAS[kind] as z.ZodType).safeParse(data ?? []);
  if (!rows.success) return { ok: false };
  return {
    ok: true,
    body: { kind: PATH_OF[kind], from: range.from, to: range.to, units: { ...API_UNITS }, count: rows.data.length, data: rows.data },
  };
}
