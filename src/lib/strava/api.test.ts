import { describe, expect, it } from "vitest";
import { createStravaApi, nearLimit, parseRateLimit } from "./api";
import { needsRefresh, openStravaTokens, sealStravaTokens, tokensFrom } from "./tokens";

const config = { clientId: "12345", clientSecret: "client-secret-value", tokenKey: Buffer.alloc(32, 3) };
type Call = { url: string; init: RequestInit };

function fakeFetch(responses: (Response | Error)[]) {
  const calls: Call[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const next = responses.shift();
    if (!next) throw new Error("no more responses");
    if (next instanceof Error) throw next;
    return next;
  }) as typeof fetch;
  return { fn, calls };
}
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
const tokenBody = { token_type: "Bearer", access_token: "access-1", refresh_token: "refresh-1", expires_at: 1_800_000_000, expires_in: 21600, athlete: { id: 777 } };
const form = (c: Call) => new URLSearchParams(String(c.init.body));

describe("token sealing", () => {
  it("round-trips, never stores the tokens in clear text, and fails with another key", () => {
    const t = tokensFrom(tokenBody);
    const blob = sealStravaTokens(t, config.tokenKey);
    expect(blob).not.toContain("access-1");
    expect(blob).not.toContain("refresh-1");
    expect(blob.length).toBeGreaterThanOrEqual(20);
    expect(openStravaTokens(blob, config.tokenKey)).toEqual({ accessToken: "access-1", refreshToken: "refresh-1", expiresAt: 1_800_000_000 });
    expect(openStravaTokens(blob, Buffer.alloc(32, 4))).toBeNull();
    expect(openStravaTokens("v1.x.y.z", config.tokenKey)).toBeNull();
  });

  it("refreshes five minutes before expiry, or when the expiry is unknown", () => {
    const t = { accessToken: "a", refreshToken: "r", expiresAt: 1000 };
    expect(needsRefresh(t, 600_000)).toBe(false);
    expect(needsRefresh(t, 701_000)).toBe(true);
    expect(needsRefresh({ ...t, expiresAt: null }, 0)).toBe(true);
  });
});

describe("rate limits", () => {
  it("reads Strava's 15-minute and daily usage and flags when either is nearly used up", () => {
    const h = new Headers({ "X-RateLimit-Limit": "200,2000", "X-RateLimit-Usage": "50,1990" });
    const r = parseRateLimit(h)!;
    expect(r).toEqual({ shortLimit: 200, shortUsage: 50, dailyLimit: 2000, dailyUsage: 1990 });
    expect(nearLimit(r)).toBe(true);
    expect(nearLimit({ shortLimit: 200, shortUsage: 50, dailyLimit: 2000, dailyUsage: 100 })).toBe(false);
    expect(parseRateLimit(new Headers())).toBeNull();
    expect(parseRateLimit(new Headers({ "X-RateLimit-Limit": "x", "X-RateLimit-Usage": "1,2" }))).toBeNull();
  });

  it("uses the stricter read limit when Strava sends one", () => {
    const h = new Headers({ "X-RateLimit-Limit": "200,2000", "X-RateLimit-Usage": "10,10", "X-ReadRateLimit-Limit": "100,1000", "X-ReadRateLimit-Usage": "95,100" });
    expect(nearLimit(parseRateLimit(h)!)).toBe(true);
  });
});

describe("createStravaApi", () => {
  it("exchanges a code on the server with the client secret in the body", async () => {
    const f = fakeFetch([json(tokenBody)]);
    const r = await createStravaApi(config, f.fn).exchangeCode("abcdef1234567890");
    expect(r).toMatchObject({ ok: true, data: { tokens: { accessToken: "access-1", refreshToken: "refresh-1", expiresAt: 1_800_000_000 }, athleteId: 777 } });
    expect(f.calls[0].url).toBe("https://www.strava.com/oauth/token");
    expect(f.calls[0].init.method).toBe("POST");
    const body = form(f.calls[0]);
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("code")).toBe("abcdef1234567890");
    expect(body.get("client_id")).toBe("12345");
    expect(body.get("client_secret")).toBe("client-secret-value");
    expect(f.calls[0].url).not.toContain("client-secret-value");
  });

  it("refreshes with the refresh token and keeps the rotated pair", async () => {
    const f = fakeFetch([json({ ...tokenBody, access_token: "access-2", refresh_token: "refresh-2", athlete: undefined })]);
    const r = await createStravaApi(config, f.fn).refresh("refresh-1");
    expect(r).toMatchObject({ ok: true, data: { accessToken: "access-2", refreshToken: "refresh-2" } });
    expect(form(f.calls[0]).get("grant_type")).toBe("refresh_token");
    expect(form(f.calls[0]).get("refresh_token")).toBe("refresh-1");
  });

  it("creates an activity with the bearer token and returns its id", async () => {
    const f = fakeFetch([json({ id: 12345678901, name: "Push day" }, 201)]);
    const r = await createStravaApi(config, f.fn).createActivity("access-1", {
      name: "Push day",
      sport_type: "WeightTraining",
      start_date_local: "2026-12-22T07:30:00",
      elapsed_time: 3600,
      description: "Bench press: 3 sets",
    });
    expect(r).toMatchObject({ ok: true, data: { id: 12345678901 } });
    expect(f.calls[0].url).toBe("https://www.strava.com/api/v3/activities");
    expect(new Headers(f.calls[0].init.headers).get("authorization")).toBe("Bearer access-1");
    expect(form(f.calls[0]).get("sport_type")).toBe("WeightTraining");
    expect(form(f.calls[0]).get("elapsed_time")).toBe("3600");
  });

  it("lists activities after a time, page by page, skipping items it can't read", async () => {
    const good = { id: 1, name: "Run", sport_type: "Run", start_date: "2026-12-20T01:00:00Z", start_date_local: "2026-12-20T06:30:00Z", elapsed_time: 1800, moving_time: 1700 };
    const f = fakeFetch([json([good, { id: "bad" }], 200, { "X-RateLimit-Limit": "200,2000", "X-RateLimit-Usage": "1,1" })]);
    const r = await createStravaApi(config, f.fn).listActivities("access-1", { after: 1_766_000_000, page: 2, perPage: 50 });
    if (!r.ok) throw new Error(r.reason);
    expect(r.data).toHaveLength(1);
    expect(r.data[0].id).toBe(1);
    expect(r.rate?.shortUsage).toBe(1);
    const url = new URL(f.calls[0].url);
    expect(url.pathname).toBe("/api/v3/athlete/activities");
    expect(url.searchParams.get("after")).toBe("1766000000");
    expect(url.searchParams.get("page")).toBe("2");
    expect(url.searchParams.get("per_page")).toBe("50");
  });

  it("deauthorizes with the access token", async () => {
    const f = fakeFetch([json({ access_token: "access-1" })]);
    expect((await createStravaApi(config, f.fn).deauthorize("access-1")).ok).toBe(true);
    expect(f.calls[0].url).toBe("https://www.strava.com/oauth/deauthorize");
    expect(new Headers(f.calls[0].init.headers).get("authorization")).toBe("Bearer access-1");
    expect(form(f.calls[0]).get("access_token")).toBe("access-1");
  });

  it("turns 429, 401, 4xx, 5xx, network errors and odd bodies into reasons without throwing", async () => {
    const f = fakeFetch([
      json({ message: "Rate Limit Exceeded" }, 429, { "X-RateLimit-Limit": "200,2000", "X-RateLimit-Usage": "201,500" }),
      json({ message: "Authorization Error" }, 401),
      json({ message: "Bad Request" }, 400),
      json({}, 503),
      new TypeError("fetch failed"),
      json({ nothing: true }),
    ]);
    const api = createStravaApi(config, f.fn);
    const limited = await api.createActivity("a", { name: "x", sport_type: "WeightTraining", start_date_local: "2026-12-22T07:30:00", elapsed_time: 60, description: "" });
    expect(limited).toMatchObject({ ok: false, reason: "rate_limited", status: 429, rate: { shortUsage: 201 } });
    expect(await api.listActivities("a", { after: 0 })).toMatchObject({ ok: false, reason: "unauthorized", status: 401 });
    expect(await api.exchangeCode("abcdef1234567890")).toMatchObject({ ok: false, reason: "rejected", status: 400 });
    expect(await api.refresh("r")).toMatchObject({ ok: false, reason: "unavailable", status: 503 });
    expect(await api.refresh("r")).toMatchObject({ ok: false, reason: "unavailable", status: 0 });
    expect(await api.refresh("r")).toMatchObject({ ok: false, reason: "unavailable" });
  });
});
