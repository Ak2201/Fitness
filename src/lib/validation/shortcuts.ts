import { z } from "zod";
import { MEALS } from "@/lib/food/nutrition";

/** Shortcuts may send numbers as text, sometimes with a decimal comma ("78,4"). Empty → null. */
const num = (schema: z.ZodNumber) =>
  z.preprocess((v) => {
    if (typeof v === "string") {
      const t = v.trim().replace(",", ".");
      return t === "" ? null : Number(t);
    }
    return v;
  }, schema);
const optionalNum = (schema: z.ZodNumber) =>
  z.preprocess((v) => (v === undefined || (typeof v === "string" && v.trim() === "") ? null : typeof v === "string" ? Number(v.trim().replace(",", ".")) : v), schema.nullable());

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the date as YYYY-MM-DD").optional();

export const shortcutWeightSchema = z.object({
  weightKg: num(z.number({ error: "Send the weight in kg" }).min(25, "Weight must be 25–350 kg").max(350, "Weight must be 25–350 kg")),
  date,
});

// "snack(s)" from Shortcuts made before Phase 11 means the evening snack.
const MEAL_ALIASES: Record<string, (typeof MEALS)[number]> = {
  snack: "evening_snack",
  snacks: "evening_snack",
  "morning snack": "morning_snack",
  "evening snack": "evening_snack",
};
export const shortcutFoodSchema = z.object({
  meal: z.preprocess(
    (v) => (typeof v === "string" ? (MEAL_ALIASES[v.trim().toLowerCase()] ?? v.trim().toLowerCase()) : v),
    z.enum(MEALS, { error: "Meal must be breakfast, morning snack, lunch, evening snack or dinner" }),
  ),
  kcal: num(z.number({ error: "Send the calories" }).min(1, "Calories must be 1–5000").max(5000, "Calories must be 1–5000")),
  name: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 60) : "Quick add"), z.string()),
  protein: optionalNum(z.number().min(0).max(500)).transform((v) => v ?? 0),
  carbs: optionalNum(z.number().min(0).max(500)).transform((v) => v ?? 0),
  fat: optionalNum(z.number().min(0).max(500)).transform((v) => v ?? 0),
  date,
});

/** Minutes as a number, "45", "45 min" or "45,5". */
const minutes = z.preprocess(
  (v) => (typeof v === "string" ? Number(v.trim().replace(/\s*min(utes)?$/i, "").replace(",", ".")) : v),
  z.number({ error: "Send each workout's minutes as a number" }).min(1, "Workout minutes must be 1–1440").max(1440, "Workout minutes must be 1–1440"),
);

export const shortcutWorkoutSchema = z.object({
  type: z.string({ error: "Send each workout's type" }).trim().min(1, "Send each workout's type").max(80),
  start: z.string({ error: "Send each workout's start date (Format Date → ISO 8601)" }).trim().min(10).max(40),
  minutes,
  kcal: optionalNum(z.number().min(0).max(5000)),
});

export const shortcutHealthSchema = z
  .object({
    activeKcal: optionalNum(z.number().min(0).max(10000)),
    weightKg: optionalNum(z.number().min(25).max(350)),
    steps: optionalNum(z.number().int("Steps must be a whole number").min(0).max(200000)),
    /** Shortcuts sends an empty list as "" or omits it when there were no workouts. */
    workouts: z.preprocess((v) => (v === undefined || v === "" || v === null ? [] : v), z.array(shortcutWorkoutSchema).max(30, "Send at most 30 workouts at a time")),
    date,
  })
  .refine((v) => v.activeKcal !== null || v.weightKg !== null || v.workouts.length > 0, "Send activeKcal, weightKg and/or workouts");
