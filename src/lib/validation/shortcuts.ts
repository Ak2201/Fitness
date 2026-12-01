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

const MEAL_ALIASES: Record<string, (typeof MEALS)[number]> = { snacks: "snack" };
export const shortcutFoodSchema = z.object({
  meal: z.preprocess(
    (v) => (typeof v === "string" ? (MEAL_ALIASES[v.trim().toLowerCase()] ?? v.trim().toLowerCase()) : v),
    z.enum(MEALS, { error: "Meal must be breakfast, lunch, dinner or snack" }),
  ),
  kcal: num(z.number({ error: "Send the calories" }).min(1, "Calories must be 1–5000").max(5000, "Calories must be 1–5000")),
  name: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 60) : "Quick add"), z.string()),
  protein: optionalNum(z.number().min(0).max(500)).transform((v) => v ?? 0),
  carbs: optionalNum(z.number().min(0).max(500)).transform((v) => v ?? 0),
  fat: optionalNum(z.number().min(0).max(500)).transform((v) => v ?? 0),
  date,
});

export const shortcutHealthSchema = z
  .object({
    activeKcal: optionalNum(z.number().min(0).max(10000)),
    weightKg: optionalNum(z.number().min(25).max(350)),
    date,
  })
  .refine((v) => v.activeKcal !== null || v.weightKg !== null, "Send activeKcal and/or weightKg");
