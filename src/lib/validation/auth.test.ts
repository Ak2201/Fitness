import { describe, expect, it } from "vitest";
import { credentialsSchema } from "./auth";

describe("credentialsSchema", () => {
  it("accepts a valid email and password", () => {
    expect(credentialsSchema.safeParse({ email: "me@example.com", password: "longenough" }).success).toBe(true);
  });
  it.each([
    { email: "nope", password: "longenough" },
    { email: "me@example.com", password: "short" },
    { email: "me@example.com", password: "x".repeat(73) },
    { email: "", password: "" },
  ])("rejects %o", (input) => {
    expect(credentialsSchema.safeParse(input).success).toBe(false);
  });
});
