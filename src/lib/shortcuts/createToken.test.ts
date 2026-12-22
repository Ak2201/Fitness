import { describe, expect, it } from "vitest";
import { createTokenSchema } from "./createToken";

describe("createTokenSchema", () => {
  it("makes write-only keys unless reading is asked for", () => {
    expect(createTokenSchema.parse({ name: "iPhone", timezone: "Asia/Kolkata" })).toEqual({ name: "iPhone", timezone: "Asia/Kolkata", canRead: false });
    expect(createTokenSchema.parse({ name: "Laptop", timezone: null, canRead: true }).canRead).toBe(true);
  });
  it("accepts only a real boolean for canRead", () => {
    expect(createTokenSchema.safeParse({ name: "x", timezone: null, canRead: "true" }).success).toBe(false);
    expect(createTokenSchema.safeParse({ name: "x", timezone: null, canRead: 1 }).success).toBe(false);
  });
  it("checks the name and time zone", () => {
    expect(createTokenSchema.safeParse({ name: "  ", timezone: null }).success).toBe(false);
    expect(createTokenSchema.safeParse({ name: "a".repeat(41), timezone: null }).success).toBe(false);
    expect(createTokenSchema.safeParse({ name: "iPhone", timezone: "Mars/Olympus" }).success).toBe(false);
    expect(createTokenSchema.parse({ name: "  iPad ", timezone: null }).name).toBe("iPad");
  });
});
