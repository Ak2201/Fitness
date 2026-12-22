import { z } from "zod";

/** Shortcuts may send a number as text (with a decimal comma), or an empty value when Health has none. */
const optionalKg = z.preprocess(
  (v) => (v === undefined || v === null || (typeof v === "string" && v.trim() === "") ? null : typeof v === "string" ? Number(v.trim().replace(",", ".")) : v),
  z.number({ error: "Send the weight in kg" }).min(25, "Weight must be 25–350 kg").max(350, "Weight must be 25–350 kg").nullable(),
);

/** Pending workouts for Health. The body weight (from Health, optional) only sharpens the energy estimate. */
export const healthPendingSchema = z.object({ weightKg: optionalKg.optional() });

const uuid = z.uuid("That doesn't look like a workout id");
/** Shortcuts sends an empty list as "" and a single item as plain text. */
const idList = z.preprocess(
  (v) => (v === undefined || v === null || v === "" ? [] : typeof v === "string" ? [v] : v),
  z.array(uuid).max(50, "Send at most 50 workouts at a time"),
);

/** Workouts the Shortcut saved to Health: one `id` (inside "Repeat with each") and/or a list of `ids`. */
export const healthSavedSchema = z
  .object({ id: uuid.optional(), ids: idList })
  .transform((v) => [...new Set([...(v.id ? [v.id] : []), ...v.ids])])
  .refine((ids) => ids.length > 0, "Send the id of the workout you saved")
  .refine((ids) => ids.length <= 50, "Send at most 50 workouts at a time");

/** What shortcut_health_pending returns (checked, never trusted blindly). */
export const pendingRowsSchema = z
  .array(
    z.object({
      id: z.string(),
      name: z.string().nullish(),
      startedAt: z.string(),
      finishedAt: z.string(),
      // Latest weigh-in (same on every row; absent before migration 20261225000000).
      weightKg: z.number().min(25).max(350).nullish(),
    }),
  )
  .max(500);
