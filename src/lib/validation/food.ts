import { z } from "zod";
import { addDays } from "@/lib/nutrition";
import { MEALS } from "@/lib/food/nutrition";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date");

const macro = (max: number) => z.number().min(0).max(max);
export const macrosSchema = z.object({
  kcal: macro(5000),
  protein: macro(500),
  carbs: macro(500),
  fat: macro(500),
});

/** Logs can be added for the past year, up to tomorrow (time zones). */
export function logDateSchema(today: string) {
  const min = addDays(today, -365);
  const max = addDays(today, 1);
  return isoDate.refine((d) => d >= min && d <= max, "Pick a date within the last year");
}

export const mealSchema = z.enum(MEALS);

/** Fibre and sugar (g) and sodium (mg) in one unit; null when the source doesn't say. */
const extraSchema = z.object({
  fiber: z.number().min(0).max(500).nullable(),
  sugar: z.number().min(0).max(1000).nullable(),
  sodiumMg: z.number().min(0).max(50000).nullable(),
});

const sourceId = z.string().min(1).max(64).regex(/^[A-Za-z0-9-]+$/);

/** What the add-food screen sends. Totals are never accepted; the server multiplies perUnit × quantity. */
export function makeLogFoodSchema(today: string) {
  return z
    .object({
      date: logDateSchema(today),
      meal: mealSchema,
      source: z.enum(["usda", "off", "custom", "builtin"]),
      sourceId,
      name: z.string().trim().min(1).max(120),
      brand: z.string().trim().max(120).nullable(),
      note: z.string().trim().max(40).nullable(),
      unit: z.object({
        label: z.string().trim().min(1).max(60),
        gramsPerUnit: z.number().positive().max(5000).nullable(),
        perUnit: macrosSchema,
        extraPerUnit: extraSchema.nullable().optional(),
      }),
      quantity: z.number().positive("Enter an amount").max(5000),
    })
    .superRefine((v, ctx) => {
      const g = v.unit.gramsPerUnit;
      if (g !== null) {
        // Nothing has more than ~9 kcal per gram, and macros can't weigh more than the food.
        if (v.unit.perUnit.kcal > g * 9.5 + 1) ctx.addIssue({ code: "custom", path: ["unit"], message: "Nutrition doesn't fit the weight" });
        const macroGrams = v.unit.perUnit.protein + v.unit.perUnit.carbs + v.unit.perUnit.fat;
        if (macroGrams > g * 1.05 + 0.5) ctx.addIssue({ code: "custom", path: ["unit"], message: "Nutrition doesn't fit the weight" });
      }
      if (v.unit.perUnit.kcal * v.quantity > 10000) {
        ctx.addIssue({ code: "custom", path: ["quantity"], message: "That's more than 10,000 kcal in one entry" });
      }
    });
}
export type LogFoodInput = z.infer<ReturnType<typeof makeLogFoodSchema>>;

export function makeQuickAddSchema(today: string) {
  return z.object({
    date: logDateSchema(today),
    meal: mealSchema,
    name: z.string().trim().max(60).optional().transform((s) => (s ? s : "Quick add")),
    kcal: z.number({ error: "Enter calories" }).min(1, "Enter calories").max(5000),
    protein: macro(500).optional(),
    carbs: macro(500).optional(),
    fat: macro(500).optional(),
  });
}
export type QuickAddInput = z.infer<ReturnType<typeof makeQuickAddSchema>>;

export const updateQuantitySchema = z.object({
  id: z.uuid(),
  quantity: z.number().positive("Enter an amount").max(5000),
  /** Optional: move the entry to another meal at the same time. */
  meal: mealSchema.optional(),
});

/** Water: one tap adds a glass (or a typed amount); undo removes the latest one for that day. */
export function makeWaterSchema(today: string) {
  return z.object({ date: logDateSchema(today), ml: z.number().int().min(50, "At least 50 ml").max(2000, "At most 2 L at once") });
}
export function makeWaterUndoSchema(today: string) {
  return z.object({ date: logDateSchema(today) });
}
export const waterGoalSchema = z.object({ ml: z.number().int().min(500, "At least 0.5 L").max(6000, "At most 6 L") });

export const deleteEntrySchema = z.object({ id: z.uuid() });

export const customFoodSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a name").max(80),
    servingLabel: z.string().trim().min(1, "Describe one serving").max(40),
    gramsPerServing: z.number().positive().max(2000).nullable(),
    kcal: z.number({ error: "Enter calories" }).min(0).max(3000),
    protein: macro(300),
    carbs: macro(300),
    fat: macro(300),
  })
  .superRefine((v, ctx) => {
    if (v.gramsPerServing !== null && v.protein + v.carbs + v.fat > v.gramsPerServing * 1.05 + 0.5) {
      ctx.addIssue({ code: "custom", path: ["gramsPerServing"], message: "Macros weigh more than the serving" });
    }
  });
export type CustomFoodInput = z.infer<typeof customFoodSchema>;

export const searchQuerySchema = z.string().trim().min(2, "Type at least 2 letters").max(80);
export const barcodeSchema = z.string().trim().regex(/^\d{6,14}$/, "Barcodes are 6–14 digits");

const mealName = z.string().trim().min(1, "Give it a name").max(60, "Keep it under 60 characters");

/** Save what's logged in one meal of a day as a reusable meal. Items are read on the server. */
export function makeSaveMealSchema(today: string) {
  return z.object({ date: logDateSchema(today), meal: mealSchema, name: mealName });
}

export function makeLogSavedMealSchema(today: string) {
  return z.object({ id: z.uuid(), date: logDateSchema(today), meal: mealSchema });
}

export const savedMealIdSchema = z.object({ id: z.uuid() });

/** Copy a whole day (meal = null) or one meal to another day. */
export function makeCopyFoodSchema(today: string) {
  return z
    .object({ fromDate: logDateSchema(today), toDate: logDateSchema(today), meal: mealSchema.nullable() })
    .refine((v) => v.fromDate !== v.toDate, { message: "Pick a different day to copy to", path: ["toDate"] });
}

/** "Log this plan": what was picked; every number is re-read from the database on the server. */
export function makeLogPlanSchema(today: string) {
  const ref = z.union([z.uuid(), z.string().regex(/^\d{4}-\d{2}-\d{2}\|(breakfast|lunch|dinner|snack)$/)]);
  return z.object({
    date: logDateSchema(today),
    picks: z
      .array(
        z.object({
          slot: mealSchema,
          kind: z.enum(["past_meal", "saved_meal", "recipe"]),
          ref,
          portion: z.number().min(0.5).max(2).refine((p) => Number.isInteger(p * 4), "Use quarter portions"),
        }),
      )
      .min(1)
      .max(4),
  });
}

/**
 * Add food opened from a "Close the gap" idea: `pick=<source>:<id>` plus the suggested amount
 * (`qty`, and the `unit` label for built-ins; other foods use their usual unit from the log). Only identifies the food; every number comes from the server's own copy.
 * A bad unit or qty is just dropped (the picker opens at its usual amount).
 */
export const gapPickSchema = z
  .object({
    pick: z
      .string()
      .max(80)
      .regex(/^(usda|off|custom|builtin):[A-Za-z0-9-]{1,64}$/),
    unit: z.string().trim().min(1).max(60).optional().catch(undefined),
    qty: z.coerce.number().positive().max(5000).optional().catch(undefined),
  })
  .transform(({ pick, unit, qty }) => {
    const i = pick.indexOf(":");
    return {
      source: pick.slice(0, i) as "usda" | "off" | "custom" | "builtin",
      sourceId: pick.slice(i + 1),
      unitLabel: unit,
      quantity: qty,
    };
  });
export type GapPick = z.infer<typeof gapPickSchema>;
