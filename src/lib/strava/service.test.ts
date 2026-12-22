import { beforeEach, describe, expect, it, vi } from "vitest";

/** Strava service with a fake Supabase and a fake Strava API: claiming, never twice, refresh, auto-upload, disconnect. */
type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let respond: (op: Op) => { data?: unknown; error?: { code: string } | null } = () => ({});

function builder(op: Op) {
  const b: Record<string, unknown> = {};
  for (const m of ["select", "insert", "update", "upsert", "delete", "eq", "is", "not", "gt", "gte", "in", "order", "limit", "maybeSingle", "single"]) {
    b[m] = (...args: unknown[]) => {
      op.calls.push([m, args]);
      return b;
    };
  }
  b.then = (resolve: (v: unknown) => void) => resolve({ data: null, error: null, ...respond(op) });
  return b;
}
const fake = {
  from(table: string) {
    const op: Op = { table, calls: [] };
    ops.push(op);
    return builder(op);
  },
};
vi.mock("@/lib/workouts/queries", () => ({
  getWorkoutWithSets: async () => ({
    workout: { name: "Push day", performed_on: "2026-12-22", started_at: "2026-12-22T02:00:00Z", finished_at: "2026-12-22T03:00:00Z", duration_seconds: 3600 },
    sets: [{ exercise_slug: "barbell-bench-press", weight_kg: 80, reps: 8, duration_seconds: null, distance_m: null, set_type: "normal" }],
  }),
  getExerciseInfo: async () => (slug: string) => (slug === "barbell-bench-press" ? { name: "Bench press", trackingType: "weight_reps" } : null),
}));
vi.mock("@/lib/units/queries", () => ({ getUnits: async () => ({ weight: "kg", distance: "km" }) }));

const { sendWorkoutToStrava, autoUploadToStrava, disconnectStrava, getStravaStatus, importRecentStrava } = await import("./service.server");
const { sealStravaTokens, openStravaTokens } = await import("./tokens");
const { pendingClaim, CLAIM_STALE_SECONDS } = await import("./activity");

const config = { clientId: "12345", clientSecret: "secret", tokenKey: Buffer.alloc(32, 5) };
const now = new Date("2026-12-22T04:00:00Z");
const CLAIM = pendingClaim(now);
const fresh = { accessToken: "access-1", refreshToken: "refresh-1", expiresAt: now.getTime() / 1000 + 3600 };
let conn: { token_blob: string; scope: string; auto_upload: boolean } | null;
let workout: { id: string; finished_at: string | null; strava_activity_id: number | null } | null;
let claimRows: unknown[];
const W = "33333333-3333-4333-8333-333333333333";

function fakeApi(over: Partial<Record<string, unknown>> = {}) {
  return {
    exchangeCode: vi.fn(),
    refresh: vi.fn(async () => ({ ok: true, data: { accessToken: "access-2", refreshToken: "refresh-2", expiresAt: now.getTime() / 1000 + 21600 }, rate: null })),
    deauthorize: vi.fn(async () => ({ ok: true, data: true, rate: null })),
    createActivity: vi.fn(async () => ({ ok: true, data: { id: 98765432101 }, rate: null })),
    listActivities: vi.fn(),
    ...over,
  } as never;
}
const updates = (table: string) => ops.filter((o) => o.table === table && o.calls.some(([m]) => m === "update")).map((o) => o.calls.find(([m]) => m === "update")![1][0] as Record<string, unknown>);

beforeEach(() => {
  ops.length = 0;
  conn = { token_blob: sealStravaTokens(fresh, config.tokenKey), scope: "read,activity:write,activity:read", auto_upload: true };
  workout = { id: W, finished_at: "2026-12-22T03:00:00Z", strava_activity_id: null };
  claimRows = [{ id: W }];
  respond = (op) => {
    const isUpdate = op.calls.some(([m]) => m === "update");
    if (op.table === "strava_connections" && !isUpdate && !op.calls.some(([m]) => m === "delete")) return { data: conn };
    if (op.table === "workout_logs" && !isUpdate) return { data: workout };
    if (op.table === "workout_logs" && isUpdate && (op.calls.find(([m]) => m === "update")![1][0] as { strava_activity_id: number }).strava_activity_id === CLAIM)
      return { data: claimRows };
    if (op.table === "strava_connections" && isUpdate) return { data: [{ user_id: "user-1" }] };
    return {};
  };
});

describe("sendWorkoutToStrava", () => {
  it("claims the workout, uploads a weight-training activity and stores Strava's id", async () => {
    const api = fakeApi();
    const r = await sendWorkoutToStrava(fake as never, "user-1", W, "Asia/Kolkata", { config, api, now });
    expect(r).toEqual({ ok: true, activityId: 98765432101 });
    const sent = (api as unknown as { createActivity: { mock: { calls: [string, Record<string, unknown>][] } } }).createActivity.mock.calls[0];
    expect(sent[0]).toBe("access-1");
    expect(sent[1]).toMatchObject({ name: "Push day", sport_type: "WeightTraining", start_date_local: "2026-12-22T07:30:00Z", elapsed_time: 3600 });
    expect(sent[1].description).toContain("Bench press: 1 set, best 80 kg × 8");
    expect(updates("workout_logs")).toEqual([{ strava_activity_id: CLAIM }, { strava_activity_id: 98765432101 }]);
    const claim = ops.find((o) => o.table === "workout_logs" && o.calls.some(([m, a]) => m === "update" && (a[0] as { strava_activity_id: number }).strava_activity_id === CLAIM))!;
    expect(claim.calls).toContainEqual(["is", ["strava_activity_id", null]]);
    const store = ops.filter((o) => o.table === "workout_logs" && o.calls.some(([m]) => m === "update")).at(-1)!;
    expect(store.calls).toContainEqual(["eq", ["strava_activity_id", CLAIM]]);
  });

  it("never uploads twice: already sent, in flight, or claimed by someone else first", async () => {
    const api = fakeApi();
    workout = { id: W, finished_at: "x", strava_activity_id: 5 };
    expect(await sendWorkoutToStrava(fake as never, "user-1", W, undefined, { config, api, now })).toMatchObject({ ok: false, problem: "already" });
    workout = { id: W, finished_at: "x", strava_activity_id: pendingClaim(new Date(now.getTime() - 60_000)) };
    expect(await sendWorkoutToStrava(fake as never, "user-1", W, undefined, { config, api, now })).toMatchObject({ ok: false, problem: "sending" });
    workout = { id: W, finished_at: "x", strava_activity_id: null };
    claimRows = [];
    expect(await sendWorkoutToStrava(fake as never, "user-1", W, undefined, { config, api, now })).toMatchObject({ ok: false, problem: "already" });
    expect((api as unknown as { createActivity: { mock: { calls: unknown[] } } }).createActivity.mock.calls).toHaveLength(0);
  });

  it("releases the claim when Strava refuses, and says when it's rate limited", async () => {
    const api = fakeApi({ createActivity: vi.fn(async () => ({ ok: false, reason: "rate_limited", status: 429, rate: null })) });
    expect(await sendWorkoutToStrava(fake as never, "user-1", W, undefined, { config, api, now })).toMatchObject({ ok: false, problem: "rate_limited" });
    expect(updates("workout_logs")).toEqual([{ strava_activity_id: CLAIM }, { strava_activity_id: null }]);
  });

  it("takes over a claim that went stale (an upload that was cut off), matching the exact old claim", async () => {
    const old = pendingClaim(new Date(now.getTime() - (CLAIM_STALE_SECONDS + 5) * 1000));
    workout = { id: W, finished_at: "x", strava_activity_id: old };
    expect(await sendWorkoutToStrava(fake as never, "user-1", W, undefined, { config, api: fakeApi(), now })).toMatchObject({ ok: true });
    const claim = ops.find((o) => o.table === "workout_logs" && o.calls.some(([m, a]) => m === "update" && (a[0] as { strava_activity_id: number }).strava_activity_id === CLAIM))!;
    expect(claim.calls).toContainEqual(["eq", ["strava_activity_id", old]]);
  });

  it("a refused upload (4xx) is a plain failure; only 401 asks to reconnect", async () => {
    const rejected = fakeApi({ createActivity: vi.fn(async () => ({ ok: false, reason: "rejected", status: 400, rate: null })) });
    expect(await sendWorkoutToStrava(fake as never, "user-1", W, undefined, { config, api: rejected, now })).toMatchObject({ ok: false, problem: "failed" });
    const unauthorized = fakeApi({ createActivity: vi.fn(async () => ({ ok: false, reason: "unauthorized", status: 401, rate: null })) });
    expect(await sendWorkoutToStrava(fake as never, "user-1", W, undefined, { config, api: unauthorized, now })).toMatchObject({ ok: false, problem: "reconnect" });
  });

  it("refreshes an expiring token and stores the rotated pair sealed", async () => {
    conn!.token_blob = sealStravaTokens({ ...fresh, expiresAt: now.getTime() / 1000 + 60 }, config.tokenKey);
    const api = fakeApi();
    expect((await sendWorkoutToStrava(fake as never, "user-1", W, undefined, { config, api, now })).ok).toBe(true);
    const stored = updates("strava_connections")[0];
    expect(String(stored.token_blob)).not.toContain("refresh-2");
    expect(openStravaTokens(String(stored.token_blob), config.tokenKey)).toMatchObject({ accessToken: "access-2", refreshToken: "refresh-2" });
    expect((api as unknown as { createActivity: { mock: { calls: [string][] } } }).createActivity.mock.calls[0][0]).toBe("access-2");
  });

  it("asks to reconnect when the refresh is refused, and refuses without the upload permission", async () => {
    conn!.token_blob = sealStravaTokens({ ...fresh, expiresAt: 1 }, config.tokenKey);
    const api = fakeApi({ refresh: vi.fn(async () => ({ ok: false, reason: "rejected", status: 400, rate: null })) });
    expect(await sendWorkoutToStrava(fake as never, "user-1", W, undefined, { config, api, now })).toMatchObject({ ok: false, problem: "reconnect" });
    conn = { token_blob: sealStravaTokens(fresh, config.tokenKey), scope: "read,activity:read", auto_upload: false };
    expect(await sendWorkoutToStrava(fake as never, "user-1", W, undefined, { config, api: fakeApi(), now })).toMatchObject({ ok: false, problem: "no_scope" });
  });

  it("is off without the server settings, and refuses unfinished workouts", async () => {
    expect(await sendWorkoutToStrava(fake as never, "user-1", W, undefined, { config: null })).toMatchObject({ ok: false, problem: "off" });
    workout = { id: W, finished_at: null, strava_activity_id: null };
    expect(await sendWorkoutToStrava(fake as never, "user-1", W, undefined, { config, api: fakeApi(), now })).toMatchObject({ ok: false, problem: "not_finished" });
  });
});

describe("autoUploadToStrava", () => {
  it("uploads only when auto-upload is on, and never throws", async () => {
    const api = fakeApi();
    conn!.auto_upload = false;
    await autoUploadToStrava(fake as never, "user-1", W, undefined, { config, api, now });
    expect((api as unknown as { createActivity: { mock: { calls: unknown[] } } }).createActivity.mock.calls).toHaveLength(0);
    conn!.auto_upload = true;
    await autoUploadToStrava(fake as never, "user-1", W, undefined, { config, api, now });
    expect((api as unknown as { createActivity: { mock: { calls: unknown[] } } }).createActivity.mock.calls).toHaveLength(1);
    const broken = fakeApi({ createActivity: vi.fn(async () => Promise.reject(new Error("boom"))) });
    await expect(autoUploadToStrava(fake as never, "user-1", W, undefined, { config, api: broken, now })).resolves.toBeUndefined();
  });
});

describe("disconnectStrava", () => {
  it("revokes at Strava and deletes the row, even when Strava can't be reached", async () => {
    const api = fakeApi({ deauthorize: vi.fn(async () => ({ ok: false, reason: "unavailable", status: 0, rate: null })) });
    expect(await disconnectStrava(fake as never, "user-1", { config, api, now })).toEqual({ ok: true });
    expect((api as unknown as { deauthorize: { mock: { calls: [string][] } } }).deauthorize.mock.calls[0][0]).toBe("access-1");
    expect(ops.some((o) => o.table === "strava_connections" && o.calls.some(([m]) => m === "delete"))).toBe(true);
  });
});

describe("getStravaStatus", () => {
  it("never returns the tokens", async () => {
    respond = () => ({ data: { athlete_id: 7, auto_upload: true, scope: "read,activity:write", created_at: "2026-12-01T00:00:00Z" } });
    const s = await getStravaStatus(fake as never, "user-1", { config });
    expect(s).toEqual({ enabled: true, connection: { athleteId: 7, autoUpload: true, canUpload: true, canRead: false, connectedAt: "2026-12-01T00:00:00Z" } });
    const select = ops[0].calls.find(([m]) => m === "select")![1][0];
    expect(select).not.toContain("token_blob");
    expect(await getStravaStatus(fake as never, "user-1", { config: null })).toEqual({ enabled: false, connection: null });
  });
});

describe("importRecentStrava (not mounted until activity_logs accepts source 'strava')", () => {
  const run = (over: Record<string, unknown>) => ({ id: 1, name: "Run", sport_type: "Run", start_date: "2026-12-20T01:00:00Z", start_date_local: "2026-12-20T06:30:00Z", elapsed_time: 1800, moving_time: 1800, ...over });
  const page = (data: unknown[], rate: unknown = null) => ({ ok: true, data, rate });

  it("adds new activities as source 'strava', skipping ones already imported and ones this app uploaded", async () => {
    respond = (op) => {
      if (op.table === "strava_connections") return { data: conn };
      if (op.table === "activity_logs" && op.calls.some(([m]) => m === "select")) return { data: [{ external_id: "strava-2" }] };
      if (op.table === "workout_logs") return { data: [{ strava_activity_id: 3 }] };
      if (op.table === "body_metrics") return { data: { weight_kg: 70 } };
      return {};
    };
    const list = vi.fn(async () => page([run({ id: 1 }), run({ id: 2 }), run({ id: 3, sport_type: "WeightTraining" })]));
    const r = await importRecentStrava(fake as never, "user-1", { config, api: fakeApi({ listActivities: list }), now });
    expect(r).toEqual({ ok: true, added: 1, skipped: 2, partial: false });
    const upsert = ops.find((o) => o.table === "activity_logs" && o.calls.some(([m]) => m === "upsert"))!.calls.find(([m]) => m === "upsert")![1];
    expect(upsert[0]).toEqual([expect.objectContaining({ user_id: "user-1", source: "strava", external_id: "strava-1", type: "running", calories_estimated: true })]);
    expect(upsert[1]).toEqual({ onConflict: "user_id,external_id", ignoreDuplicates: true });
    const uploadedQuery = ops.find((o) => o.table === "workout_logs")!;
    expect(uploadedQuery.calls).toContainEqual(["gt", ["strava_activity_id", 0]]);
    expect((list.mock.calls[0] as unknown[])[1]).toMatchObject({ page: 1, perPage: 100 });
  });

  it("stops paging near the rate limit and reports a partial import; fails cleanly when the first page fails", async () => {
    respond = (op) => (op.table === "strava_connections" ? { data: conn } : op.table === "body_metrics" ? { data: null } : { data: [] });
    const full = Array.from({ length: 100 }, (_, i) => run({ id: 100 + i }));
    const near = { shortLimit: 200, shortUsage: 190, dailyLimit: 2000, dailyUsage: 10 };
    const list = vi.fn(async () => page(full, near));
    const r = await importRecentStrava(fake as never, "user-1", { config, api: fakeApi({ listActivities: list }), now });
    expect(r).toMatchObject({ ok: true, partial: true });
    expect(list).toHaveBeenCalledTimes(1);
    const limited = vi.fn(async () => ({ ok: false, reason: "rate_limited", status: 429, rate: null }));
    expect(await importRecentStrava(fake as never, "user-1", { config, api: fakeApi({ listActivities: limited }), now })).toMatchObject({ ok: false, problem: "rate_limited" });
  });

  it("needs read permission", async () => {
    conn = { token_blob: sealStravaTokens(fresh, config.tokenKey), scope: "read,activity:write", auto_upload: false };
    expect(await importRecentStrava(fake as never, "user-1", { config, api: fakeApi(), now })).toMatchObject({ ok: false, problem: "no_scope" });
  });
});
