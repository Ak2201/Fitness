import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc: (...a: unknown[]) => rpc(...a) }) }));

const pending = await import("./pending/route");
const saved = await import("./saved/route");
const { generateToken } = await import("@/lib/shortcuts/tokens");

const { token, hash } = generateToken();
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const call = (handler: (r: Request) => Promise<Response>, body?: unknown, auth: string | null = `Bearer ${token}`, method = "POST") =>
  handler(
    new Request("https://fitplan.example/api/shortcuts/health/x", {
      method,
      headers: auth ? { authorization: auth, "content-type": "application/json" } : {},
      body: method === "GET" ? undefined : typeof body === "string" ? body : JSON.stringify(body ?? {}),
    }),
  );
const json = async (r: Response) => ({ status: r.status, ...(await r.json()) });

const PENDING = [
  { id: A, name: "Push day", startedAt: "2026-12-01T12:30:45.5+00:00", finishedAt: "2026-12-01T13:30:45.5+00:00" },
  { id: B, name: "Legs", startedAt: "2026-12-02T12:00:00+00:00", finishedAt: "2026-12-02T12:45:00+00:00" },
];

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_x");
  rpc.mockReset().mockImplementation(async (fn: string) => {
    if (fn === "shortcut_health_pending") return { data: PENDING, error: null };
    if (fn === "shortcut_health_mark_saved") return { data: 1, error: null };
    return { data: null, error: null };
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("GET/POST /api/shortcuts/health/pending", () => {
  it("needs the key and sends only its hash", async () => {
    expect((await call(pending.GET, undefined, null, "GET")).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
    await call(pending.GET, undefined, undefined, "GET");
    expect(rpc).toHaveBeenCalledWith("shortcut_health_pending", { p_token_hash: hash });
    expect(JSON.stringify(rpc.mock.calls)).not.toContain(token);
    expect(rpc).toHaveBeenCalledTimes(1); // no extra time-zone lookup: each call counts toward the hourly limit
  });

  it("shapes each workout for Log Workout, with an estimated energy and no name", async () => {
    const r = await call(pending.GET, undefined, undefined, "GET");
    expect(r.headers.get("cache-control")).toBe("no-store");
    const body = await json(r);
    expect(body).toMatchObject({ status: 200, ok: true, count: 2, message: "2 workouts to save to Apple Health." });
    expect(body.workouts[0]).toEqual({
      id: A,
      type: "Traditional Strength Training",
      start: "2026-12-01T12:30:45Z",
      end: "2026-12-01T13:30:45Z",
      minutes: 60,
      kcal: 175, // (3.5 − 1) × 70 kg default × 1 h
      kcalEstimated: true,
    });
    expect(JSON.stringify(body)).not.toMatch(/Push day|Legs/);
  });

  it("uses the weight from Health when the Shortcut sends it", async () => {
    const body = await json(await call(pending.POST, { weightKg: "80,0" }));
    expect(body.workouts[0].kcal).toBe(200);
    expect((await call(pending.POST, { weightKg: "" })).status).toBe(200);
    expect(await json(await call(pending.POST, { weightKg: 900 }))).toMatchObject({ status: 400, message: /25–350/ });
  });

  it("uses the latest weigh-in from the app first, then Health's weight, and never echoes the weight", async () => {
    const withWeight = PENDING.map((p) => ({ ...p, weightKg: 90 }));
    rpc.mockResolvedValueOnce({ data: withWeight, error: null });
    const got = await json(await call(pending.GET, undefined, undefined, "GET"));
    expect(got.workouts[0].kcal).toBe(225); // (3.5 − 1) × 90 kg × 1 h
    expect(JSON.stringify(got)).not.toMatch(/weight|90/i);
    rpc.mockResolvedValueOnce({ data: withWeight, error: null });
    expect((await json(await call(pending.POST, { weightKg: 80 }))).workouts[0].kcal).toBe(225);
    rpc.mockResolvedValueOnce({ data: PENDING.map((p) => ({ ...p, weightKg: null })), error: null });
    expect((await json(await call(pending.POST, { weightKg: 80 }))).workouts[0].kcal).toBe(200);
    rpc.mockResolvedValueOnce({ data: PENDING.map((p) => ({ ...p, weightKg: 9000 })), error: null });
    expect((await call(pending.GET, undefined, undefined, "GET")).status).toBe(500);
  });

  it("says when there is nothing to save, and reports key problems clearly", async () => {
    rpc.mockResolvedValueOnce({ data: [], error: null });
    expect(await json(await call(pending.GET, undefined, undefined, "GET"))).toMatchObject({ count: 0, workouts: [], message: "Nothing new to save to Apple Health." });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "28000" } });
    expect(await json(await call(pending.GET, undefined, undefined, "GET"))).toMatchObject({ status: 401, message: /More → Shortcuts/ });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "53400" } });
    expect((await call(pending.GET, undefined, undefined, "GET")).status).toBe(429);
  });

  it("an unexpected database reply is refused, not passed on", async () => {
    rpc.mockResolvedValueOnce({ data: { nope: true }, error: null });
    expect((await call(pending.GET, undefined, undefined, "GET")).status).toBe(500);
  });
});

describe("POST /api/shortcuts/health/saved", () => {
  it("marks one workout (inside Repeat with each) or a list", async () => {
    expect(await json(await call(saved.POST, { id: A }))).toMatchObject({ status: 200, message: "Marked 1 workout as saved in Apple Health." });
    expect(rpc).toHaveBeenLastCalledWith("shortcut_health_mark_saved", { p_token_hash: hash, p_ids: [A] });
    rpc.mockResolvedValueOnce({ data: 2, error: null });
    expect(await json(await call(saved.POST, { ids: [A, B, A] }))).toMatchObject({ message: "Marked 2 workouts as saved in Apple Health." });
    expect(rpc).toHaveBeenLastCalledWith("shortcut_health_mark_saved", { p_token_hash: hash, p_ids: [A, B] });
    await call(saved.POST, { ids: B });
    expect(rpc).toHaveBeenLastCalledWith("shortcut_health_mark_saved", { p_token_hash: hash, p_ids: [B] });
  });

  it("already marked (or not yours) changes nothing", async () => {
    rpc.mockResolvedValueOnce({ data: 0, error: null });
    expect(await json(await call(saved.POST, { id: A }))).toMatchObject({ status: 200, message: "Already marked as saved in Apple Health." });
  });

  it("rejects missing, malformed and too many ids before reaching the database", async () => {
    expect((await call(saved.POST, {})).status).toBe(400);
    expect(await json(await call(saved.POST, { id: "42" }))).toMatchObject({ status: 400, message: /workout id/ });
    const many = Array.from({ length: 51 }, (_, i) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, "0")}`);
    expect((await call(saved.POST, { ids: many })).status).toBe(400);
    expect((await call(saved.POST, { id: A }, null)).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });
});
