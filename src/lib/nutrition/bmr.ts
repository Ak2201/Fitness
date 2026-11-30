import { assertFinite } from "./assert";
import { parseISODate } from "./dates";
import type { Sex } from "./types";

/** Mifflin-St Jeor resting energy expenditure in kcal/day (unrounded). */
export function calcBMR(sex: Sex, weightKg: number, heightCm: number, ageYears: number): number {
  assertFinite("weightKg", weightKg, Number.MIN_VALUE);
  assertFinite("heightCm", heightCm, Number.MIN_VALUE);
  assertFinite("ageYears", ageYears, 0);
  const sexConstant = sex === "male" ? 5 : sex === "female" ? -161 : Number.NaN;
  assertFinite("sex", sexConstant);
  return 10 * weightKg + 6.25 * heightCm - 5 * ageYears + sexConstant;
}

/** Completed years between dateOfBirth and today (both YYYY-MM-DD). */
export function ageFromDob(dateOfBirth: string, today: string): number {
  const dob = parseISODate(dateOfBirth);
  const now = parseISODate(today);
  if (dob > now) throw new RangeError("date of birth is in the future");
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const beforeBirthday =
    now.getUTCMonth() < dob.getUTCMonth() ||
    (now.getUTCMonth() === dob.getUTCMonth() && now.getUTCDate() < dob.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}
