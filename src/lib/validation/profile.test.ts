import { describe, expect, it } from "vitest";
import {
  bodyDetailsChanged,
  changePasswordSchema,
  cmToFeetInches,
  feetInchesToCm,
  isUnder18,
  makeProfileSchema,
} from "./profile";

const TODAY = "2026-12-22";
const schema = makeProfileSchema(TODAY);
const base = { displayName: "Sam", dateOfBirth: "1990-05-01", sex: "male", height: { unit: "cm", cm: 178 } };

describe("makeProfileSchema", () => {
  it("accepts a full profile and stores height in cm", () => {
    expect(schema.parse(base)).toEqual({ displayName: "Sam", dateOfBirth: "1990-05-01", sex: "male", heightCm: 178 });
  });

  it("trims names, turns an empty name into null and rejects long names", () => {
    expect(schema.parse({ ...base, displayName: "  Alex  " }).displayName).toBe("Alex");
    expect(schema.parse({ ...base, displayName: "   " }).displayName).toBeNull();
    expect(schema.parse({ ...base, displayName: "x".repeat(80) }).displayName).toHaveLength(80);
    expect(schema.safeParse({ ...base, displayName: "x".repeat(81) }).success).toBe(false);
  });

  it("allows body details to be left empty (before a plan is set up)", () => {
    expect(schema.parse({ displayName: "", dateOfBirth: "", sex: null, height: null })).toEqual({
      displayName: null,
      dateOfBirth: null,
      sex: null,
      heightCm: null,
    });
  });

  it("checks ages: blocks under 13, over 100, future and invalid dates; lets 13-17 through", () => {
    expect(schema.safeParse({ ...base, dateOfBirth: "2014-01-01" }).success).toBe(false); // 12
    expect(schema.safeParse({ ...base, dateOfBirth: "2013-12-22" }).success).toBe(true); // 13 today
    expect(schema.safeParse({ ...base, dateOfBirth: "2010-06-01" }).success).toBe(true); // 16
    expect(schema.safeParse({ ...base, dateOfBirth: "1925-01-01" }).success).toBe(false); // 101
    expect(schema.safeParse({ ...base, dateOfBirth: "2027-01-01" }).success).toBe(false);
    expect(schema.safeParse({ ...base, dateOfBirth: "1990-02-30" }).success).toBe(false);
    expect(schema.safeParse({ ...base, dateOfBirth: "01/05/1990" }).success).toBe(false);
  });

  it("checks heights in cm (100-250) and keeps one decimal", () => {
    expect(schema.safeParse({ ...base, height: { unit: "cm", cm: 99.9 } }).success).toBe(false);
    expect(schema.safeParse({ ...base, height: { unit: "cm", cm: 250.1 } }).success).toBe(false);
    expect(schema.safeParse({ ...base, height: { unit: "cm", cm: Number.NaN } }).success).toBe(false);
    expect(schema.parse({ ...base, height: { unit: "cm", cm: 100 } }).heightCm).toBe(100);
    expect(schema.parse({ ...base, height: { unit: "cm", cm: 172.46 } }).heightCm).toBe(172.5);
  });

  it("converts feet and inches on the server and checks the result", () => {
    expect(schema.parse({ ...base, height: { unit: "ftin", feet: 5, inches: 10 } }).heightCm).toBe(177.8);
    expect(schema.safeParse({ ...base, height: { unit: "ftin", feet: 3, inches: 0 } }).success).toBe(false); // 91 cm
    expect(schema.safeParse({ ...base, height: { unit: "ftin", feet: 5, inches: 12 } }).success).toBe(false);
    expect(schema.safeParse({ ...base, height: { unit: "ftin", feet: 5.5, inches: 0 } }).success).toBe(false);
  });

  it("only accepts male or female", () => {
    expect(schema.safeParse({ ...base, sex: "other" }).success).toBe(false);
    expect(schema.parse({ ...base, sex: "female" }).sex).toBe("female");
  });

  it("drops anything that isn't a profile field", () => {
    expect(schema.parse({ ...base, id: "someone-else", weight_unit: "lb" })).not.toHaveProperty("id");
  });
});

describe("isUnder18", () => {
  it("flags 13-17 year olds, counting birthdays exactly", () => {
    expect(isUnder18("2008-12-23", TODAY)).toBe(true); // turns 18 tomorrow
    expect(isUnder18("2008-12-22", TODAY)).toBe(false); // 18 today
    expect(isUnder18("1990-05-01", TODAY)).toBe(false);
    expect(isUnder18(null, TODAY)).toBe(false);
    expect(isUnder18("not-a-date", TODAY)).toBe(false);
  });
});

describe("bodyDetailsChanged", () => {
  const before = { displayName: "Sam", dateOfBirth: "1990-05-01", sex: "male" as const, heightCm: 178 };
  it("is true only when date of birth, sex or height change", () => {
    expect(bodyDetailsChanged(before, { ...before, displayName: "Sammy" })).toBe(false);
    expect(bodyDetailsChanged(before, { ...before, heightCm: 178.0 })).toBe(false);
    expect(bodyDetailsChanged(before, { ...before, heightCm: 179 })).toBe(true);
    expect(bodyDetailsChanged(before, { ...before, sex: "female" })).toBe(true);
    expect(bodyDetailsChanged(before, { ...before, dateOfBirth: "1991-05-01" })).toBe(true);
    expect(bodyDetailsChanged({ ...before, heightCm: null }, before)).toBe(true);
  });
});

describe("feet and inches helpers", () => {
  it("convert both ways without drifting", () => {
    expect(feetInchesToCm(6, 0)).toBe(182.9);
    expect(cmToFeetInches(182.9)).toEqual({ feet: 6, inches: 0 });
    expect(cmToFeetInches(177.8)).toEqual({ feet: 5, inches: 10 });
    expect(cmToFeetInches(152.4)).toEqual({ feet: 5, inches: 0 });
    // 11.6 in rounds up to the next foot instead of showing 12 inches
    expect(cmToFeetInches(181.9)).toEqual({ feet: 6, inches: 0 });
  });
});

describe("changePasswordSchema", () => {
  const ok = { currentPassword: "old-secret", newPassword: "new-secret-1", confirmPassword: "new-secret-1" };
  it("needs the current password, 8-72 characters, a matching confirm and a different password", () => {
    expect(changePasswordSchema.safeParse(ok).success).toBe(true);
    expect(changePasswordSchema.safeParse({ ...ok, currentPassword: "" }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ ...ok, newPassword: "short", confirmPassword: "short" }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ ...ok, newPassword: "x".repeat(73), confirmPassword: "x".repeat(73) }).success).toBe(false);
    const mismatch = changePasswordSchema.safeParse({ ...ok, confirmPassword: "new-secret-2" });
    expect(mismatch.success).toBe(false);
    expect(mismatch.error?.issues[0]).toMatchObject({ path: ["confirmPassword"], message: "The new passwords don't match" });
    const same = changePasswordSchema.safeParse({ ...ok, newPassword: "old-secret", confirmPassword: "old-secret" });
    expect(same.error?.issues[0]?.path).toEqual(["newPassword"]);
  });
});
