import { describe, expect, it } from "vitest";
import { stravaConfig } from "./config";
import { authorizeUrl, canRead, canUpload, grantedScopes, STRAVA_SCOPE } from "./oauth";
import { createState, STATE_TTL_SECONDS, verifyState } from "./state";

const key = Buffer.alloc(32, 9);
const env = { STRAVA_CLIENT_ID: "12345", STRAVA_CLIENT_SECRET: "s".repeat(40), STRAVA_TOKEN_SECRET: key.toString("base64") };

describe("stravaConfig", () => {
  it("is on only when all three variables are set and valid", () => {
    const c = stravaConfig(env)!;
    expect(c.clientId).toBe("12345");
    expect(c.tokenKey.equals(key)).toBe(true);
    expect(stravaConfig({ ...env, STRAVA_CLIENT_ID: "" })).toBeNull();
    expect(stravaConfig({ ...env, STRAVA_CLIENT_SECRET: undefined })).toBeNull();
    expect(stravaConfig({ ...env, STRAVA_TOKEN_SECRET: "short" })).toBeNull();
    expect(stravaConfig({ ...env, STRAVA_CLIENT_ID: "abc" })).toBeNull();
    expect(stravaConfig({})).toBeNull();
  });
});

describe("authorizeUrl", () => {
  it("asks Strava for write and read access with our state and callback", () => {
    const url = new URL(authorizeUrl({ clientId: "12345", redirectUri: "https://app.example.com/api/strava/callback", state: "abc.def" }));
    expect(url.origin + url.pathname).toBe("https://www.strava.com/oauth/authorize");
    expect(url.searchParams.get("client_id")).toBe("12345");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("redirect_uri")).toBe("https://app.example.com/api/strava/callback");
    expect(url.searchParams.get("scope")).toBe(STRAVA_SCOPE);
    expect(STRAVA_SCOPE).toBe("activity:write,activity:read");
    expect(url.searchParams.get("state")).toBe("abc.def");
    // "force" shows the consent screen again on reconnect, so a user who unticked uploads can allow them.
    expect(url.searchParams.get("approval_prompt")).toBe("force");
  });
});

describe("granted scopes", () => {
  it("reads the comma-separated list Strava sends back (the user can untick boxes)", () => {
    expect(grantedScopes("read,activity:write,activity:read")).toEqual(["read", "activity:write", "activity:read"]);
    expect(grantedScopes(undefined)).toEqual([]);
    expect(canUpload(grantedScopes("read,activity:write"))).toBe(true);
    expect(canUpload(grantedScopes("read,activity:read"))).toBe(false);
    expect(canRead(grantedScopes("read,activity:read_all"))).toBe(true);
    expect(canRead(grantedScopes("read,activity:write"))).toBe(false);
  });
});

describe("OAuth state", () => {
  const now = new Date("2026-12-22T10:00:00Z");
  const user = "11111111-1111-4111-8111-111111111111";

  it("accepts the state it made for the same user while it matches the cookie", () => {
    const s = createState(user, key, now);
    expect(verifyState(s, s, user, key, new Date(now.getTime() + 60_000))).toBe(true);
  });

  it("refuses another user, a different cookie, a tampered or expired state, or another key", () => {
    const s = createState(user, key, now);
    expect(verifyState(s, s, "22222222-2222-4222-8222-222222222222", key, now)).toBe(false);
    expect(verifyState(s, createState(user, key, now), user, key, now)).toBe(false);
    expect(verifyState(s, undefined, user, key, now)).toBe(false);
    const [payload, sig] = s.split(".");
    const forged = `${Buffer.from(JSON.stringify({ u: user, e: now.getTime() / 1000 + 99999, n: "x" })).toString("base64url")}.${sig}`;
    expect(verifyState(forged, forged, user, key, now)).toBe(false);
    expect(verifyState(`${payload}.${sig}x`, `${payload}.${sig}x`, user, key, now)).toBe(false);
    expect(verifyState(s, s, user, key, new Date(now.getTime() + (STATE_TTL_SECONDS + 1) * 1000))).toBe(false);
    expect(verifyState(s, s, user, Buffer.alloc(32, 1), now)).toBe(false);
    expect(verifyState("nonsense", "nonsense", user, key, now)).toBe(false);
  });

  it("is a different value every time", () => {
    expect(createState(user, key, now)).not.toBe(createState(user, key, now));
  });
});
