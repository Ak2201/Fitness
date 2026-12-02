import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LoggerExercise } from "@/lib/workouts/viewModel";

/** Apple Watch Shortcut routes with a fake Supabase: the key → session swap, and what gets logged. */
const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SESSION = "a5a5a5a5-a5a5-4a5a-8a5a-a5a5a5a5a5a5";
const SECRET = randomBytes(32);

const state = {
  rpc: vi.fn(),
  refresh: vi.fn(),
  claims: { sub: USER, session_id: SESSION, role: "authenticated" } as Record<string, unknown> | null,
  headers: [] as Record<string, string>[],
};
vi.mock("@supabase/supabase-js", () => ({
  createClient: (_u: string, _k: string, opts?: { global?: { headers?: Record<string, string> } }) => {
    state.headers.push(opts?.global?.headers ?? {});
    return {
      rpc: (...a: unknown[]) => state.rpc(...a),
      auth: {
        refreshSession: (...a: unknown[]) => state.refresh(...a),
        getClaims: async () => ({ data: state.claims ? { claims: state.claims } : null, error: null }),
      },
    };
  },
}));
const queries = { getOpenWorkout: vi.fn() };
vi.mock("@/lib/workouts/queries", () => queries);
const upNext = { planUpNext: vi.fn() };
vi.mock("@/lib/watch/upNext.server", () => upNext);
const service = { loadWorkout: vi.fn(), startWorkoutFor: vi.fn(), saveSetFor: vi.fn() };
vi.mock("@/lib/workouts/service.server", () => service);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const next = await import("./next/route");
const logNext = await import("./log-next/route");
const { generateShortcutKey, sealTokens, openTokens } = await import("@/lib/watch/shortcutKey");

const { key, hash } = generateShortcutKey();
const req = (path: string, method = "GET", body?: unknown, auth: string | null = `Bearer ${key}`) =>
  new Request(`https://fitplan.example${path}`, {
    method,
    headers: { "content-type": "application/json", ...(auth ? { authorization: auth } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const json = async (r: Response) => ({ status: r.status, ...(await r.json()) });

const bench = (saved: number[] = []): LoggerExercise => ({
  id: "e1",
  slug: "barbell-bench-press",
  name: "Bench Press",
  equipment: "barbell",
  trackingType: "weight_reps",
  position: 1,
  targetSets: 2,
  repMin: 6,
  repMax: 10,
  restSeconds: 120,
  supersetGroup: null,
  notes: null,
  targets: [
    { setNumber: 1, weightKg: 60, reps: 8 },
    { setNumber: 2, weightKg: 60, reps: 8 },
  ],
  reason: "add_reps",
  explanation: null,
  previous: [],
  lastDate: null,
  bests: null,
  saved: saved.map((n) => ({ id: `s${n}`, exercise_slug: "barbell-bench-press", set_number: n, weight_kg: 60, reps: 8, duration_seconds: null, distance_m: null, rpe: null, set_type: "normal" as const })),
});
const OPEN = { id: "w1", name: "Push" };
const loaded = (saved: number[] = []) => ({ workout: OPEN, exercises: [bench(saved)], units: { weight: "kg", distance: "km" } });

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_x");
  vi.stubEnv("WATCH_KEY_SECRET", SECRET.toString("base64"));
  state.claims = { sub: USER, session_id: SESSION, role: "authenticated" };
  state.headers = [];
  state.refresh.mockReset().mockResolvedValue({ data: { session: { access_token: "access-2", refresh_token: "refresh-2", expires_at: 1_900_000_000 } }, error: null });
  state.rpc.mockReset().mockImplementation(async (fn: string) => {
    if (fn === "watch_key_session") return { data: { deviceId: "d1", blob: sealTokens({ accessToken: "access-1", refreshToken: "refresh-1", expiresAt: 4_000_000_000 }, SECRET), timezone: "Asia/Kolkata" }, error: null };
    return { data: null, error: null };
  });
  for (const f of [...Object.values(service), queries.getOpenWorkout, upNext.planUpNext]) f.mockReset();
  queries.getOpenWorkout.mockResolvedValue(OPEN);
  service.loadWorkout.mockResolvedValue(loaded());
  service.saveSetFor.mockResolvedValue({ ok: true, id: "s1" });
});
afterEach(() => vi.unstubAllEnvs());

describe("watch Shortcuts: the key", () => {
  it("needs a watch key; an iPhone Shortcut key or none is refused", async () => {
    expect((await json(await next.GET(req("/x", "GET", undefined, null)))).status).toBe(401);
    expect((await next.GET(req("/x", "GET", undefined, "Bearer fp_" + "x".repeat(43)))).status).toBe(401);
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("is turned off (not broken) when the server has no secret", async () => {
    vi.stubEnv("WATCH_KEY_SECRET", "");
    expect(await json(await next.GET(req("/x")))).toMatchObject({ status: 503, message: /switched on/ });
  });

  it("only its hash reaches the database; unknown, signed-out and over-limit keys get plain messages", async () => {
    await next.GET(req("/x"));
    expect(state.rpc).toHaveBeenCalledWith("watch_key_session", { p_key_hash: hash });
    expect(JSON.stringify(state.rpc.mock.calls)).not.toContain(key);
    state.rpc.mockResolvedValueOnce({ data: null, error: { code: "28000" } });
    expect(await json(await next.GET(req("/x")))).toMatchObject({ status: 401, message: /Make a new one/ });
    state.rpc.mockResolvedValueOnce({ data: null, error: { code: "53400" } });
    expect((await next.GET(req("/x"))).status).toBe(429);
  });

  it("runs as the user with the key's session; refreshes it when needed and stores the rotated tokens sealed", async () => {
    await next.GET(req("/x"));
    expect(state.headers.some((h) => h.Authorization === "Bearer access-1")).toBe(true);
    expect(state.refresh).not.toHaveBeenCalled();

    state.rpc.mockImplementation(async (fn: string) =>
      fn === "watch_key_session" ? { data: { deviceId: "d1", blob: sealTokens({ accessToken: "old", refreshToken: "refresh-1", expiresAt: null }, SECRET), timezone: null }, error: null } : { data: null, error: null },
    );
    await next.GET(req("/x"));
    expect(state.refresh).toHaveBeenCalledWith({ refresh_token: "refresh-1" });
    const stored = state.rpc.mock.calls.find(([fn]) => fn === "watch_key_store")![1] as { p_blob: string };
    expect(stored.p_blob).not.toContain("refresh-2");
    expect(openTokens(stored.p_blob, SECRET)).toMatchObject({ accessToken: "access-2", refreshToken: "refresh-2" });
    expect(state.headers.some((h) => h.Authorization === "Bearer access-2")).toBe(true);
  });

  it("stores the rotated tokens through a client without the user's session, and stops if that fails", async () => {
    state.rpc.mockImplementation(async (fn: string) =>
      fn === "watch_key_session"
        ? { data: { deviceId: "d1", blob: sealTokens({ accessToken: "old", refreshToken: "refresh-1", expiresAt: null }, SECRET), timezone: null }, error: null }
        : { data: null, error: { code: "42501" } },
    );
    expect((await next.GET(req("/x"))).status).toBe(500);
    expect(service.loadWorkout).not.toHaveBeenCalled();
  });

  it("a session that can't be refreshed (signed out) says so", async () => {
    state.rpc.mockImplementation(async (fn: string) =>
      fn === "watch_key_session" ? { data: { deviceId: "d1", blob: sealTokens({ accessToken: "old", refreshToken: "gone", expiresAt: 1 }, SECRET), timezone: null }, error: null } : { data: null, error: null },
    );
    state.refresh.mockResolvedValue({ data: { session: null }, error: { code: "refresh_token_not_found" } });
    expect(await json(await next.GET(req("/x")))).toMatchObject({ status: 401, message: /doesn't work any more/ });
  });
});

describe("GET /api/shortcuts/watch/next", () => {
  it("shows the next set with what the Shortcut needs to log it", async () => {
    const r = await json(await next.GET(req("/api/shortcuts/watch/next")));
    expect(r).toMatchObject({ status: 200, state: "set", message: "Bench Press · set 1 of 2\n60 kg × 8", exerciseSlug: "barbell-bench-press", setNumber: 1, reps: 8, restSeconds: 120 });
  });

  it("with no workout open: tells you the plan's next session, or starts it with ?start=1", async () => {
    queries.getOpenWorkout.mockResolvedValueOnce(null);
    upNext.planUpNext.mockResolvedValue({ sessionId: "11111111-1111-4111-8111-111111111111", name: "Upper A", exercises: 6, isToday: true, date: "2026-12-02" });
    expect(await json(await next.GET(req("/api/shortcuts/watch/next")))).toMatchObject({ state: "idle", message: /Upper A \(today\)/ });
    expect(service.startWorkoutFor).not.toHaveBeenCalled();

    queries.getOpenWorkout.mockResolvedValueOnce(null).mockResolvedValueOnce(OPEN);
    service.startWorkoutFor.mockResolvedValue({ ok: true, id: "w1", resumed: false });
    expect(await json(await next.GET(req("/api/shortcuts/watch/next?start=1")))).toMatchObject({ state: "set" });
    expect(service.startWorkoutFor.mock.calls[0][1]).toEqual({ kind: "session", id: "11111111-1111-4111-8111-111111111111" });
  });

  it("without a plan it asks you to start on the phone; when everything's logged it says so", async () => {
    queries.getOpenWorkout.mockResolvedValueOnce(null);
    upNext.planUpNext.mockResolvedValue(null);
    expect(await json(await next.GET(req("/api/shortcuts/watch/next?start=1")))).toMatchObject({ state: "idle", message: /phone/ });
    service.loadWorkout.mockResolvedValue(loaded([1, 2]));
    expect(await json(await next.GET(req("/api/shortcuts/watch/next")))).toMatchObject({ state: "done", message: /All sets done in Push/ });
  });
});

describe("POST /api/shortcuts/watch/log-next", () => {
  it("logs the next set at its target (blank reps = keep the target) and says what's next and how long to rest", async () => {
    const r = await json(await logNext.POST(req("/x", "POST", { exerciseSlug: "barbell-bench-press", setNumber: "1", reps: "" })));
    expect(r).toMatchObject({ status: 200, restSeconds: 120, done: false });
    expect(r.message).toBe("Logged Bench Press: 60 kg × 8\nNext: Bench Press · set 2 of 2 · 60 kg × 8");
    expect(service.saveSetFor.mock.calls[0][1]).toMatchObject({ workoutId: "w1", exerciseSlug: "barbell-bench-press", setNumber: 1, weightKg: 60, reps: 8, rpe: null, setType: "normal" });
  });

  it("uses changed reps, and after the last set there's no rest", async () => {
    service.loadWorkout.mockResolvedValue(loaded([1]));
    const r = await json(await logNext.POST(req("/x", "POST", { exerciseSlug: "barbell-bench-press", setNumber: 2, reps: "6" })));
    expect(r).toMatchObject({ restSeconds: 0, done: true });
    expect(r.message).toBe("Logged Bench Press: 60 kg × 6\nAll sets done. Finish on your phone.");
    expect(service.saveSetFor.mock.calls[0][1].reps).toBe(6);
  });

  it("never logs a set twice: if the shown set was logged meanwhile, it refuses", async () => {
    service.loadWorkout.mockResolvedValue(loaded([1]));
    expect(await json(await logNext.POST(req("/x", "POST", { exerciseSlug: "barbell-bench-press", setNumber: 1 })))).toMatchObject({ status: 409, message: /already logged/ });
    expect(service.saveSetFor).not.toHaveBeenCalled();
  });

  it("checks its input and needs an open workout", async () => {
    expect((await logNext.POST(req("/x", "POST", { reps: "lots" }))).status).toBe(400);
    expect((await logNext.POST(req("/x", "POST", { exerciseSlug: "barbell-bench-press" }))).status).toBe(400);
    queries.getOpenWorkout.mockResolvedValueOnce(null);
    expect((await logNext.POST(req("/x", "POST", {}))).status).toBe(409);
  });
});
