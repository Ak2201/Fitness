import { z } from "zod";
import { ageFromDob, parseISODate } from "@/lib/nutrition";
import { credentialsSchema } from "./auth";
import { MAX_AGE, MIN_AGE, SEXES } from "./onboarding";

/** Same limits as the `profiles.height_cm` check constraint. */
export const MIN_HEIGHT_CM = 100;
export const MAX_HEIGHT_CM = 250;
export const ADULT_AGE = 18;
const CM_PER_INCH = 2.54;

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Feet + inches to cm, one decimal (the column is numeric(5,1)). */
export function feetInchesToCm(feet: number, inches: number): number {
  return round1((feet * 12 + inches) * CM_PER_INCH);
}

/** cm to whole feet and inches for display (never shows 12 inches). */
export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const total = Math.round(cm / CM_PER_INCH);
  return { feet: Math.floor(total / 12), inches: total % 12 };
}

/** True for a valid date of birth that makes someone younger than 18 today. Never blocks: only flags. */
export function isUnder18(dateOfBirth: string | null | undefined, today: string): boolean {
  if (!dateOfBirth) return false;
  try {
    return ageFromDob(dateOfBirth, today) < ADULT_AGE;
  } catch {
    return false;
  }
}

export interface ProfileValues {
  displayName: string | null;
  dateOfBirth: string | null;
  sex: (typeof SEXES)[number] | null;
  heightCm: number | null;
}

/** Date of birth, sex and height feed the plan's targets; the name doesn't. */
export function bodyDetailsChanged(before: ProfileValues, after: ProfileValues): boolean {
  const h = (n: number | null) => (n === null ? null : round1(Number(n)));
  return before.dateOfBirth !== after.dateOfBirth || before.sex !== after.sex || h(before.heightCm) !== h(after.heightCm);
}

const emptyToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

const heightInput = z.discriminatedUnion("unit", [
  z.object({ unit: z.literal("cm"), cm: z.number({ error: "Enter your height" }).finite("Enter your height") }),
  z.object({
    unit: z.literal("ftin"),
    feet: z.number({ error: "Enter feet" }).int("Use whole feet").min(0).max(9),
    inches: z.number({ error: "Enter inches" }).min(0, "Inches go from 0 to 11").lt(12, "Inches go from 0 to 11"),
  }),
])
  .transform((h, ctx) => {
    const cm = h.unit === "cm" ? round1(h.cm) : feetInchesToCm(h.feet, h.inches);
    if (cm < MIN_HEIGHT_CM || cm > MAX_HEIGHT_CM) {
      ctx.addIssue({ code: "custom", message: `Height must be between ${MIN_HEIGHT_CM} and ${MAX_HEIGHT_CM} cm` });
      return z.NEVER;
    }
    return cm;
  });

/**
 * Profile form. `today` (YYYY-MM-DD, the user's local date) is passed in so age checks match on client and server.
 * Height arrives as cm or feet + inches and is always converted to cm here, on the server.
 * Ages 13-17 pass (the page flags them); under 13 is blocked, like onboarding.
 */
export function makeProfileSchema(today: string) {
  const dateOfBirth = z.preprocess(
    emptyToNull,
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date")
      .superRefine((dob, ctx) => {
        try {
          parseISODate(dob);
          const age = ageFromDob(dob, today);
          if (age < MIN_AGE || age > MAX_AGE) ctx.addIssue({ code: "custom", message: `Age must be between ${MIN_AGE} and ${MAX_AGE}` });
        } catch {
          ctx.addIssue({ code: "custom", message: "Use a valid date in the past" });
        }
      })
      .nullable(),
  );

  return z
    .object({
      displayName: z.preprocess(emptyToNull, z.string().trim().max(80, "Name is too long (80 characters at most)").nullable()).optional(),
      dateOfBirth,
      sex: z.preprocess(emptyToNull, z.enum(SEXES, { error: "Choose male or female" }).nullable()),
      height: heightInput.nullable(),
    })
    .transform((v): ProfileValues => ({ displayName: v.displayName ?? null, dateOfBirth: v.dateOfBirth, sex: v.sex, heightCm: v.height }));
}

/** Change password: the current one (checked against Supabase first), then the new one twice. */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(72),
    newPassword: credentialsSchema.shape.password,
    confirmPassword: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.newPassword !== v.confirmPassword) ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "The new passwords don't match" });
    else if (v.newPassword === v.currentPassword) ctx.addIssue({ code: "custom", path: ["newPassword"], message: "Pick a password different from your current one" });
  });

export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;
