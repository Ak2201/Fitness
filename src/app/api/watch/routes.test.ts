import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Apple Watch routes with a fake Supabase: who gets in (session + listed watch), what reaches the shared
 * workout service, and the pairing swap. The workout logic itself is tested through the server actions.
 */
const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SESSION = "a5a5a5a5-a5a5-4a5a-8a5a-a5a5a5a5a5a5";
const DEVICE = "d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d1";
const WORKOUT = "c0c0c0c0-c0c0-4c0c-8c0c-c0c0c0c0c0c0";
const ACCESS = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1In0.signature-part";

const state = {
  claims: { sub: USER, session_id: SESSION, role: "authenticated" } as Record<string, unknown> | null,
  device: { id: DEVICE, last_seen_at: new Date().toISOString() } as Record<string, unknown> | null,
  rpc: vi.fn(),
  refresh: vi.fn(),
  clients: [] as { headers: Record<string, string> }[],
  updates: [] as { table: string; values: unknown }[],
};

vi.mock("@supabase/supabase-js", () => ({
  createClient: (_url: string, _key: string, opts?: { global?: { headers?: Record<string, string> } }) => {
    const headers = opts?.global?.headers ?? {};
    state.clients.push({ headers });
    const query = (table: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        maybeSingle: async () => ({ data: table === "watch_devices" ? state.device : null, error: null }),
        update: (values: unknown) => {
          state.updates.push({ table, values });
          return q;
        },
        then: (resolve: (v: unknown) => void) => resolve({ data: null, error: null }),
      };
      return q;
    };
    return {
      auth: {
        getClaims: async () => ({ data: state.claims ? { claims: state.claims } : null, error: state.claims ? null : { message: "bad" } }),
        refreshSession: (...a: unknown[]) => state.refresh(...a),
      },
      rpc: (...a: unknown[]) => state.rpc(...a),
      from: query,
    };
  },
}));

const service = {
  startWorkoutFor: vi.fn(),
  saveSetFor: vi.fn(),
  deleteSetByNumber: vi.fn(),
  finishWorkoutFor: vi.fn(),
  summaryFor: vi.fn(),
  loadWorkout: vi.fn(),
  discardWorkoutFor: vi.fn(),
};
vi.mock("@/lib/workouts/service.server", () => service);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const strava = { scheduleStravaAutoUpload: vi.fn() };
vi.mock("@/lib/strava/after.server", () => strava);

const workouts = await import("./workouts/route");
const sets = await import("./workouts/[id]/sets/route");
const finish = await import("./workouts/[id]/finish/route");
const one = await import("./workouts/[id]/route");
const pair = await import("./pair/route");
const session = await import("./session/route");
const { encryptPayload, hashPairingCode } = await import("@/lib/watch/pairing");

const req = (method: string, body?: unknown, headers: Record<string, string> = { authorization: `Bearer ${ACCESS}` }) =>
  new Request("https://fitplan.example/api/watch/x", {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
const params = (id = WORKOUT) => ({ params: Promise.resolve({ id }) });
const json = async (r: Response) => ({ status: r.status, ...(await r.json()) });
const set = { exerciseSlug: "barbell-bench-press", position: 1, setNumber: 2, weightKg: 60, reps: 8, rpe: null, setType: "normal" };

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_x");
  state.claims = { sub: USER, session_id: SESSION, role: "authenticated" };
  state.device = { id: DEVICE, last_seen_at: new Date().toISOString() };
  state.rpc.mockReset();
  state.refresh.mockReset();
  state.clients = [];
  state.updates = [];
  for (const f of Object.values(service)) f.mockReset();
  strava.scheduleStravaAutoUpload.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("watch routes: who gets in", () => {
  it("need a Bearer access token; without one the watch is told it's signed out", async () => {
    expect(await json(await workouts.POST(req("POST", { kind: "empty" }, {})))).toMatchObject({ status: 401, signedOut: true });
    expect(service.startWorkoutFor).not.toHaveBeenCalled();
  });

  it("an expired or invalid token asks the watch to refresh (not to re-pair)", async () => {
    state.claims = null;
    expect(await json(await workouts.POST(req("POST", { kind: "empty" })))).toMatchObject({ status: 401, expired: true });
    state.claims = { sub: USER, session_id: SESSION, role: "anon" };
    expect((await workouts.POST(req("POST", { kind: "empty" }))).status).toBe(401);
  });

  it("a watch that was signed out (no longer listed) is refused even with a valid token", async () => {
    state.device = null;
    expect(await json(await workouts.POST(req("POST", { kind: "empty" })))).toMatchObject({ status: 401, signedOut: true });
    expect(service.startWorkoutFor).not.toHaveBeenCalled();
  });

  it("queries run as the user: the client carries the watch's own token (RLS applies)", async () => {
    service.startWorkoutFor.mockResolvedValue({ ok: true, id: WORKOUT, resumed: false });
    await workouts.POST(req("POST", { kind: "empty" }));
    expect(state.clients.some((c) => c.headers.Authorization === `Bearer ${ACCESS}`)).toBe(true);
    const ctx = service.startWorkoutFor.mock.calls[0][0];
    expect(ctx.userId).toBe(USER);
  });

  it("notes when the watch was last used (at most every 5 minutes)", async () => {
    state.device = { id: DEVICE, last_seen_at: "2026-01-01T00:00:00Z" };
    service.startWorkoutFor.mockResolvedValue({ ok: true, id: WORKOUT, resumed: false });
    await workouts.POST(req("POST", { kind: "empty" }));
    expect(state.updates.filter((u) => u.table === "watch_devices")).toHaveLength(1);
    state.updates = [];
    state.device = { id: DEVICE, last_seen_at: new Date().toISOString() };
    await workouts.POST(req("POST", { kind: "empty" }));
    expect(state.updates).toHaveLength(0);
  });
});

describe("POST /api/watch/workouts", () => {
  it("starts from a routine with today in the watch's time zone", async () => {
    service.startWorkoutFor.mockResolvedValue({ ok: true, id: WORKOUT, resumed: false });
    vi.useFakeTimers({ now: new Date("2026-12-01T20:00:00Z"), toFake: ["Date"] });
    const r = await json(
      await workouts.POST(req("POST", { kind: "routine", id: WORKOUT }, { authorization: `Bearer ${ACCESS}`, "x-time-zone": "Asia/Kolkata" })),
    );
    vi.useRealTimers();
    expect(r).toEqual({ status: 200, id: WORKOUT, resumed: false });
    expect(service.startWorkoutFor.mock.calls[0][0].today).toBe("2026-12-02");
    expect(service.startWorkoutFor.mock.calls[0][1]).toEqual({ kind: "routine", id: WORKOUT });
    expect(service.startWorkoutFor.mock.calls[0][2]).toBe("watch"); // so the FitPlan Sync Shortcut doesn't save it to Health again
  });

  it("rejects unknown kinds and bad ids", async () => {
    expect((await workouts.POST(req("POST", { kind: "party" }))).status).toBe(400);
    expect((await workouts.POST(req("POST", { kind: "session", id: "nope" }))).status).toBe(400);
    expect((await workouts.POST(req("POST", "not json"))).status).toBe(400);
  });
});

describe("sets", () => {
  it("PUT saves through the shared service with the workout from the URL; targets sent by the watch are ignored", async () => {
    service.saveSetFor.mockResolvedValue({ ok: true, id: "s1" });
    const r = await json(await sets.PUT(req("PUT", { ...set, targetWeightKg: 999, workoutId: "ffffffff-ffff-4fff-8fff-ffffffffffff" }), params()));
    expect(r).toEqual({ status: 200, id: "s1" });
    const sent = service.saveSetFor.mock.calls[0][1];
    expect(sent.workoutId).toBe(WORKOUT);
    expect(sent).not.toHaveProperty("targetWeightKg");
  });

  it("PUT accepts a set without rpe (the watch doesn't ask for it)", async () => {
    service.saveSetFor.mockResolvedValue({ ok: true, id: "s1" });
    const noRpe: Record<string, unknown> = { ...set };
    delete noRpe.rpe;
    expect((await sets.PUT(req("PUT", noRpe), params())).status).toBe(200);
    expect(service.saveSetFor.mock.calls[0][1].rpe).toBeNull();
  });

  it("PUT explains values that don't fit the exercise", async () => {
    service.saveSetFor.mockResolvedValue({ ok: false, error: "Enter reps", fieldErrors: { reps: "Enter reps" } });
    expect(await json(await sets.PUT(req("PUT", { ...set, reps: null }), params()))).toMatchObject({
      status: 400,
      error: "Enter reps",
      fieldErrors: { reps: "Enter reps" },
    });
    expect((await sets.PUT(req("PUT", { ...set, weightKg: 5000 }), params())).status).toBe(400);
    expect((await sets.PUT(req("PUT", set), params("nope"))).status).toBe(404);
  });

  it("DELETE removes by exercise and set number", async () => {
    service.deleteSetByNumber.mockResolvedValue({ ok: true });
    expect((await sets.DELETE(req("DELETE", { exerciseSlug: "barbell-bench-press", setNumber: 3 }), params())).status).toBe(200);
    expect(service.deleteSetByNumber.mock.calls[0].slice(1)).toEqual([WORKOUT, "barbell-bench-press", 3]);
  });
});

describe("finish and discard", () => {
  it("finish returns the summary worked out on the server", async () => {
    service.finishWorkoutFor.mockResolvedValue({ ok: true, id: WORKOUT });
    service.summaryFor.mockResolvedValue({ name: "Push", durationSeconds: 3600, sets: 12, volumeKg: 5400, records: [] });
    const r = await json(await finish.POST(req("POST", {}), params()));
    expect(r).toMatchObject({ status: 200, summary: { sets: 12, volumeKg: 5400 } });
    expect(service.finishWorkoutFor.mock.calls[0][1]).toEqual({ workoutId: WORKOUT, notes: undefined });
  });

  it("finish queues the Strava auto-upload with the watch's own client, like the web finish", async () => {
    service.finishWorkoutFor.mockResolvedValue({ ok: true, id: WORKOUT });
    service.summaryFor.mockResolvedValue({ name: "Push", durationSeconds: 3600, sets: 12, volumeKg: 5400, records: [] });
    strava.scheduleStravaAutoUpload.mockResolvedValue(undefined);
    const r = req("POST", {}, { authorization: `Bearer ${ACCESS}`, "x-time-zone": "Asia/Kolkata" });
    expect((await finish.POST(r, params())).status).toBe(200);
    expect(strava.scheduleStravaAutoUpload).toHaveBeenCalledTimes(1);
    const [client, userId, workoutId, zone] = strava.scheduleStravaAutoUpload.mock.calls[0];
    expect(client).toBe(service.finishWorkoutFor.mock.calls[0][0]); // the bearer-token (RLS) client, never a service key
    expect([userId, workoutId, zone]).toEqual([USER, WORKOUT, "Asia/Kolkata"]); // the watch's zone: it sends no cookie
  });

  it("finish still succeeds if scheduling the Strava upload blows up", async () => {
    service.finishWorkoutFor.mockResolvedValue({ ok: true, id: WORKOUT });
    service.summaryFor.mockResolvedValue({ name: "Push", durationSeconds: 3600, sets: 12, volumeKg: 5400, records: [] });
    strava.scheduleStravaAutoUpload.mockRejectedValue(new Error("boom"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await json(await finish.POST(req("POST", {}), params()))).toMatchObject({ status: 200, summary: { sets: 12 } });
    spy.mockRestore();
  });

  it("finish refuses an empty workout with the reason (and uploads nothing)", async () => {
    service.finishWorkoutFor.mockResolvedValue({ ok: false, error: "Log at least one set, or discard this workout." });
    expect(await json(await finish.POST(req("POST", {}), params()))).toMatchObject({ status: 400, error: /at least one set/ });
    expect(strava.scheduleStravaAutoUpload).not.toHaveBeenCalled();
  });

  it("GET returns 404 for a workout that isn't the user's (RLS hides it)", async () => {
    service.loadWorkout.mockResolvedValue(null);
    expect((await one.GET(req("GET"), params())).status).toBe(404);
  });
});

describe("POST /api/watch/pair", () => {
  const CODE = "K7P2-9QXM";

  it("rejects malformed codes without touching the database", async () => {
    expect((await pair.POST(req("POST", { code: "hello-world" }, {}))).status).toBe(400);
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("sends only hashes (code and address) and reports the wrong-code limit", async () => {
    state.rpc.mockResolvedValue({ data: null, error: { code: "53400" } });
    const r = await pair.POST(req("POST", { code: "k7p2 9qxm" }, { "x-forwarded-for": "203.0.113.9, 10.0.0.1" }));
    expect(r.status).toBe(429);
    const [fn, args] = state.rpc.mock.calls[0];
    expect(fn).toBe("watch_claim_pairing");
    expect(args.p_code_hash).toBe(hashPairingCode(CODE));
    expect(JSON.stringify(args)).not.toContain("203.0.113.9");
    expect(JSON.stringify(args)).not.toContain(CODE);
  });

  it("a wrong or used code gets a plain message", async () => {
    state.rpc.mockResolvedValue({ data: null, error: null });
    expect(await json(await pair.POST(req("POST", { code: CODE }, {})))).toMatchObject({ status: 400, error: /didn't work/ });
  });

  it("a right code is decrypted, rotated straight away, and the new session goes to the watch", async () => {
    state.rpc.mockResolvedValue({ data: { deviceId: DEVICE, payload: await encryptPayload("refresh-original", CODE) }, error: null });
    state.refresh.mockResolvedValue({ data: { session: { access_token: ACCESS, refresh_token: "refresh-rotated", expires_at: 1900000000 } }, error: null });
    const r = await json(await pair.POST(req("POST", { code: CODE, deviceName: "Gym watch" }, {})));
    expect(state.refresh).toHaveBeenCalledWith({ refresh_token: "refresh-original" });
    expect(r).toEqual({ status: 200, accessToken: ACCESS, refreshToken: "refresh-rotated", expiresAt: 1900000000, deviceId: DEVICE });
    expect(state.updates).toContainEqual({ table: "watch_devices", values: { name: "Gym watch" } });
  });
});

describe("POST /api/watch/session", () => {
  it("refreshes while the watch is listed, and says signed out otherwise", async () => {
    state.refresh.mockResolvedValue({ data: { session: { access_token: ACCESS, refresh_token: "r2", expires_at: 1 } }, error: null });
    expect(await json(await session.POST(req("POST", { refreshToken: "r1-refresh" }, {})))).toEqual({
      status: 200,
      accessToken: ACCESS,
      refreshToken: "r2",
      expiresAt: 1,
    });
    state.device = null;
    expect(await json(await session.POST(req("POST", { refreshToken: "r1-refresh" }, {})))).toMatchObject({ status: 401, signedOut: true });
    state.refresh.mockResolvedValue({ data: { session: null }, error: { code: "refresh_token_not_found" } });
    expect(await json(await session.POST(req("POST", { refreshToken: "r1-refresh" }, {})))).toMatchObject({ status: 401, signedOut: true });
  });
});
