import { z } from "zod";
import type { StravaConfig } from "./config";
import { tokensFrom, type StravaTokens } from "./tokens";

/**
 * The few Strava API calls we make, with `fetch` passed in so tests use a fake. Nothing here throws or logs: every call
 * returns `{ ok: true, data, rate }` or `{ ok: false, reason, status, rate }`. Response bodies are never passed on (they
 * can hold names and other personal data); callers log the status only.
 */
const OAUTH = "https://www.strava.com/oauth";
const API = "https://www.strava.com/api/v3";
const TIMEOUT_MS = 10_000;

export interface RateLimit {
  shortLimit: number;
  shortUsage: number;
  dailyLimit: number;
  dailyUsage: number;
}
export type StravaFailure = "rate_limited" | "unauthorized" | "rejected" | "unavailable";
export type StravaResult<T> = { ok: true; data: T; rate: RateLimit | null } | { ok: false; reason: StravaFailure; status: number; rate: RateLimit | null };

function pair(value: string | null): [number, number] | null {
  const m = value?.match(/^\s*(\d+)\s*,\s*(\d+)\s*$/);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/** Strava's `X-RateLimit-*` headers ("15-minute,daily"); with read limits present, the stricter of the two is kept. */
export function parseRateLimit(headers: Headers): RateLimit | null {
  const read = (prefix: string): RateLimit | null => {
    const limit = pair(headers.get(`${prefix}-Limit`));
    const usage = pair(headers.get(`${prefix}-Usage`));
    return limit && usage ? { shortLimit: limit[0], dailyLimit: limit[1], shortUsage: usage[0], dailyUsage: usage[1] } : null;
  };
  const all = read("X-RateLimit");
  const reads = read("X-ReadRateLimit");
  if (!all || !reads) return all ?? reads;
  return share(reads) > share(all) ? reads : all;
}
const share = (r: RateLimit) => Math.max(r.shortLimit ? r.shortUsage / r.shortLimit : 0, r.dailyLimit ? r.dailyUsage / r.dailyLimit : 0);

/** True when either window is at least `fraction` used: stop paging and try again later. */
export const nearLimit = (r: RateLimit | null, fraction = 0.9) => r !== null && share(r) >= fraction;

const tokenSchema = z.object({
  access_token: z.string().min(1).max(2000),
  refresh_token: z.string().min(1).max(2000),
  expires_at: z.number().int().positive(),
  athlete: z.object({ id: z.number().int().positive() }).optional(),
});

/** The fields we read from Strava's activity summaries (other fields are dropped). */
export const activitySummarySchema = z.object({
  id: z.number().int().positive(),
  name: z.string().max(500).default(""),
  sport_type: z.string().max(60).optional(),
  type: z.string().max(60).optional(),
  start_date: z.string().max(40),
  start_date_local: z.string().max(40),
  elapsed_time: z.number().nonnegative(),
  moving_time: z.number().nonnegative().optional(),
  calories: z.number().nonnegative().optional(),
});
export type StravaActivity = z.infer<typeof activitySummarySchema>;

/** A manual activity as Strava's create endpoint takes it. */
export interface NewActivity {
  name: string;
  sport_type: string;
  /** Local wall-clock time, "YYYY-MM-DDTHH:mm:ssZ" (the Z as Strava writes local times; no zone conversion). */
  start_date_local: string;
  /** Seconds. */
  elapsed_time: number;
  description: string;
}

function failure(status: number): StravaFailure {
  if (status === 429) return "rate_limited";
  if (status === 401 || status === 403) return "unauthorized";
  if (status >= 400 && status < 500) return "rejected";
  return "unavailable";
}

export function createStravaApi(config: StravaConfig, fetchImpl: typeof fetch = fetch) {
  async function call<T>(url: string, init: RequestInit, read: (body: unknown) => T | null): Promise<StravaResult<T>> {
    let res: Response;
    try {
      res = await fetchImpl(url, { ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      return { ok: false, reason: "unavailable", status: 0, rate: null };
    }
    const rate = parseRateLimit(res.headers);
    if (!res.ok) return { ok: false, reason: failure(res.status), status: res.status, rate };
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      return { ok: false, reason: "unavailable", status: res.status, rate };
    }
    const data = read(body);
    return data === null ? { ok: false, reason: "unavailable", status: res.status, rate } : { ok: true, data, rate };
  }

  const formPost = (fields: Record<string, string>, accessToken?: string): RequestInit => ({
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}) },
    body: new URLSearchParams(fields).toString(),
  });
  const tokens = (body: unknown) => {
    const p = tokenSchema.safeParse(body);
    return p.success ? p.data : null;
  };

  return {
    /** Authorization code → tokens and the athlete's id. */
    exchangeCode: (code: string) =>
      call<{ tokens: StravaTokens; athleteId: number }>(
        `${OAUTH}/token`,
        formPost({ client_id: config.clientId, client_secret: config.clientSecret, code, grant_type: "authorization_code" }),
        (b) => {
          const t = tokens(b);
          return t?.athlete ? { tokens: tokensFrom(t), athleteId: t.athlete.id } : null;
        },
      ),

    /** A new token pair; Strava may rotate the refresh token, so always store what comes back. */
    refresh: (refreshToken: string) =>
      call<StravaTokens>(
        `${OAUTH}/token`,
        formPost({ client_id: config.clientId, client_secret: config.clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }),
        (b) => {
          const t = tokens(b);
          return t ? tokensFrom(t) : null;
        },
      ),

    deauthorize: (accessToken: string) => call<true>(`${OAUTH}/deauthorize`, formPost({ access_token: accessToken }, accessToken), () => true),

    createActivity: (accessToken: string, activity: NewActivity) =>
      call<{ id: number }>(
        `${API}/activities`,
        formPost(
          {
            name: activity.name,
            sport_type: activity.sport_type,
            start_date_local: activity.start_date_local,
            elapsed_time: String(activity.elapsed_time),
            description: activity.description,
          },
          accessToken,
        ),
        (b) => {
          const p = z.object({ id: z.number().int().positive() }).safeParse(b);
          return p.success ? { id: p.data.id } : null;
        },
      ),

    listActivities: (accessToken: string, { after, page = 1, perPage = 100 }: { after: number; page?: number; perPage?: number }) =>
      call<StravaActivity[]>(
        `${API}/athlete/activities?${new URLSearchParams({ after: String(Math.floor(after)), page: String(page), per_page: String(perPage) })}`,
        { method: "GET", headers: { authorization: `Bearer ${accessToken}` } },
        (b) =>
          Array.isArray(b)
            ? b.flatMap((item) => {
                const p = activitySummarySchema.safeParse(item);
                return p.success ? [p.data] : [];
              })
            : null,
      ),
  };
}
export type StravaApi = ReturnType<typeof createStravaApi>;
