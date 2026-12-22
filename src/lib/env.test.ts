import { describe, expect, it } from "vitest";
import { checkServerEnv, isDeployed } from "./env";

const ok = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abcdefghijklmnop.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_1234567890",
  ANTHROPIC_API_KEY: "sk-ant-api03-xxxxxxxxxxxxxxxx",
  USDA_FDC_API_KEY: "abcdef123456",
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u",
  VAPID_PRIVATE_KEY: "private-key-value",
  CRON_SECRET: "c".repeat(40),
  WATCH_KEY_SECRET: Buffer.alloc(32, 7).toString("base64"),
  STRAVA_CLIENT_ID: "123456",
  STRAVA_CLIENT_SECRET: "strava-client-secret-value",
  STRAVA_TOKEN_SECRET: Buffer.alloc(32, 8).toString("base64"),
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
    const r = checkServerEnv({ ...ok, ANTHROPIC_API_KEY: "", USDA_FDC_API_KEY: undefined, NEXT_PUBLIC_VAPID_PUBLIC_KEY: "", VAPID_PRIVATE_KEY: "", CRON_SECRET: "", WATCH_KEY_SECRET: "" }, true);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toHaveLength(4);
  });

  it("reminders must be fully configured, with a long secret", () => {
    expect(checkServerEnv({ ...ok, VAPID_PRIVATE_KEY: "" }, true).errors.join()).toMatch(/half configured/);
    expect(checkServerEnv({ ...ok, CRON_SECRET: "short" }, true).errors.join()).toMatch(/at least 32/);
  });

  it("the watch key secret must be 32 bytes", () => {
    expect(checkServerEnv({ ...ok, WATCH_KEY_SECRET: "too-short" }, true).errors.join()).toMatch(/WATCH_KEY_SECRET must be 32 bytes/);
  });

  it("Strava is off when unset, and must be fully and correctly configured when set", () => {
    const off = checkServerEnv({ ...ok, STRAVA_CLIENT_ID: "", STRAVA_CLIENT_SECRET: undefined, STRAVA_TOKEN_SECRET: "" }, true);
    expect(off.errors).toEqual([]);
    expect(off.warnings.join()).toMatch(/Strava is turned off/);
    expect(checkServerEnv({ ...ok, STRAVA_CLIENT_SECRET: "" }, true).errors.join()).toMatch(/Strava is half configured/);
    expect(checkServerEnv({ ...ok, STRAVA_TOKEN_SECRET: "short" }, true).errors.join()).toMatch(/STRAVA_TOKEN_SECRET must be 32 bytes/);
    expect(checkServerEnv({ ...ok, STRAVA_CLIENT_ID: "abc" }, true).errors.join()).toMatch(/STRAVA_CLIENT_ID must be the numeric/);
    const secret = "strava-client-secret-value";
    expect(JSON.stringify(checkServerEnv({ ...ok, STRAVA_TOKEN_SECRET: "short" }, true))).not.toContain(secret);
  });

  it("never echoes a value", () => {
    const secret = "sb_secret_DO_NOT_PRINT";
    const r = checkServerEnv({ ...ok, NEXT_PUBLIC_SUPABASE_URL: secret, SUPABASE_SECRET_KEY: secret }, true);
    expect([...r.errors, ...r.warnings].join(" ")).not.toContain(secret);
  });
});
