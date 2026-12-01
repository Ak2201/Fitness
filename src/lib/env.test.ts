import { describe, expect, it } from "vitest";
import { checkServerEnv, isDeployed } from "./env";

const ok = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abcdefghijklmnop.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_1234567890",
  ANTHROPIC_API_KEY: "sk-ant-api03-xxxxxxxxxxxxxxxx",
  USDA_FDC_API_KEY: "abcdef123456",
};

describe("checkServerEnv", () => {
  it("passes a complete production setup", () => {
    expect(checkServerEnv(ok, true)).toEqual({ errors: [], warnings: [] });
  });

  it("missing Supabase settings are errors", () => {
    const r = checkServerEnv({ ...ok, NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: undefined }, true);
    expect(r.errors).toHaveLength(2);
    expect(r.errors.join(" ")).toMatch(/NEXT_PUBLIC_SUPABASE_URL/);
    expect(r.errors.join(" ")).toMatch(/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  });

  it("the Supabase URL must be https when deployed but may be http locally", () => {
    const local = { ...ok, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" };
    expect(checkServerEnv(local, true).errors.join()).toMatch(/https/);
    expect(checkServerEnv(local, false).errors).toEqual([]);
    expect(checkServerEnv({ ...ok, NEXT_PUBLIC_SUPABASE_URL: "not a url" }, false).errors.join()).toMatch(/valid URL/);
  });

  it("the secret key must never be on the deployed server", () => {
    const r = checkServerEnv({ ...ok, SUPABASE_SECRET_KEY: "sb_secret_x" }, true);
    expect(r.errors.join()).toMatch(/SUPABASE_SECRET_KEY/);
    expect(checkServerEnv({ ...ok, SUPABASE_SECRET_KEY: "sb_secret_x" }, false).errors).toEqual([]);
  });

  it("detects the hosting platform", () => {
    expect(isDeployed({ VERCEL_ENV: "production" })).toBe(true);
    expect(isDeployed({ VERCEL_ENV: "preview" })).toBe(true);
    expect(isDeployed({})).toBe(false);
  });

  it("optional keys only warn", () => {
    const r = checkServerEnv({ ...ok, ANTHROPIC_API_KEY: "", USDA_FDC_API_KEY: undefined }, true);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toHaveLength(2);
  });

  it("never echoes a value", () => {
    const secret = "sb_secret_DO_NOT_PRINT";
    const r = checkServerEnv({ ...ok, NEXT_PUBLIC_SUPABASE_URL: secret, SUPABASE_SECRET_KEY: secret }, true);
    expect([...r.errors, ...r.warnings].join(" ")).not.toContain(secret);
  });
});
