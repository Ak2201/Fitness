import { z } from "zod";
import { logDateSchema, macrosSchema, mealSchema } from "./food";

/** One ingredient as the editor sends it (same trust rules as logging a food). */
export const ingredientSchema = z
  .object({
    source: z.enum(["usda", "off", "custom", "builtin"]),
    sourceId: z.string().min(1).max(64).regex(/^[A-Za-z0-9-]+$/),
    name: z.string().trim().min(1).max(120),
    brand: z.string().trim().max(120).nullable(),
    note: z.string().trim().max(40).nullable(),
    unit: z.object({ label: z.string().trim().min(1).max(60), gramsPerUnit: z.number().positive().max(5000).nullable(), perUnit: macrosSchema }),
    quantity: z.number().positive("Enter an amount").max(5000),
  })
  .superRefine((v, ctx) => {
    const g = v.unit.gramsPerUnit;
    if (g !== null) {
      if (v.unit.perUnit.kcal > g * 9.5 + 1) ctx.addIssue({ code: "custom", path: ["unit"], message: "Nutrition doesn't fit the weight" });
      const macroGrams = v.unit.perUnit.protein + v.unit.perUnit.carbs + v.unit.perUnit.fat;
      if (macroGrams > g * 1.05 + 0.5) ctx.addIssue({ code: "custom", path: ["unit"], message: "Nutrition doesn't fit the weight" });
    }
  });
export type IngredientInput = z.infer<typeof ingredientSchema>;

export const recipeSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "Give it a name").max(80, "Keep it under 80 characters"),
  servings: z.number({ error: "How many servings does it make?" }).min(0.5, "At least half a serving").max(100, "Up to 100 servings"),
  notes: z.string().trim().max(2000).optional().transform((v) => (v ? v : null)),
  ingredients: z.array(ingredientSchema).min(1, "Add at least one ingredient").max(60, "Up to 60 ingredients"),
});

export function makeLogRecipeSchema(today: string) {
  return z.object({
    id: z.uuid(),
    date: logDateSchema(today),
    meal: mealSchema,
    servings: z.number().min(0.25, "At least a quarter serving").max(20, "Up to 20 servings"),
  });
}
