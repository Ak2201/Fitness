import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc: (...a: unknown[]) => rpc(...a) }) }));

const weight = await import("./weight/route");
const food = await import("./food/route");
const health = await import("./health/route");
const { generateToken } = await import("@/lib/shortcuts/tokens");

const { token, hash } = generateToken();
const call = (handler: (r: Request) => Promise<Response>, body: unknown, auth: string | null = `Bearer ${token}`) =>
  handler(
    new Request("https://fitplan.example/api/shortcuts/x", {
      method: "POST",
      headers: auth ? { authorization: auth, "content-type": "application/json" } : {},
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const json = async (r: Response) => ({ status: r.status, ...(await r.json()) });

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_x");
  rpc.mockReset().mockImplementation(async (fn: string) => {
    if (fn === "shortcut_context") return { data: { timezone: "Asia/Kolkata" }, error: null };
    if (fn === "shortcut_health_sync") return { data: { energy: true, weighIn: true, workoutsAdded: 1 }, error: null };
    return { data: null, error: null };
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("shortcut routes: authentication and input", () => {
  it("need a well-formed Bearer key", async () => {
    expect((await json(await call(weight.POST, { weightKg: 80 }, null))).status).toBe(401);
    expect((await json(await call(weight.POST, { weightKg: 80 }, "Bearer nope"))).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("only the hash of the key is sent to the database", async () => {
    await call(weight.POST, { weightKg: 80, date: "2026-12-01" });
    expect(rpc).toHaveBeenCalledWith("shortcut_log_weight", { p_token_hash: hash, p_date: "2026-12-01", p_weight_kg: 80 });
    expect(JSON.stringify(rpc.mock.calls)).not.toContain(token);
  });

  it("explain bad input in words a Shortcut can show", async () => {
    expect(await json(await call(weight.POST, "not json"))).toMatchObject({ status: 400, ok: false, message: /JSON/ });
    expect(await json(await call(weight.POST, { weightKg: 900 }))).toMatchObject({ status: 400, message: /25–350/ });
  });

  it("an unknown or revoked key and the rate limit are reported clearly", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "28000" } });
    expect(await json(await call(weight.POST, { weightKg: 80, date: "2026-12-01" }))).toMatchObject({ status: 401, message: /More → Shortcuts/ });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "53400" } });
    expect(await json(await call(weight.POST, { weightKg: 80, date: "2026-12-01" }))).toMatchObject({ status: 429 });
  });
});

describe("POST /api/shortcuts/weight", () => {
  it("defaults to today in the user's time zone and replies with the weight", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-01T20:00:00Z"), toFake: ["Date"] });
    const r = await json(await call(weight.POST, { weightKg: "78,45" }));
    vi.useRealTimers();
    expect(r).toMatchObject({ status: 200, ok: true, message: "Logged 78.45 kg." });
    expect(rpc).toHaveBeenLastCalledWith("shortcut_log_weight", { p_token_hash: hash, p_date: "2026-12-02", p_weight_kg: 78.45 });
  });
});

describe("POST /api/shortcuts/food", () => {
  it("adds a quick-add entry with totals rounded by the app", async () => {
    const r = await json(await call(food.POST, { meal: "Lunch", kcal: "650", name: "Office lunch", protein: 30.04, date: "2026-12-01" }));
    expect(r).toMatchObject({ status: 200, message: "Added 650 kcal to lunch." });
    expect(rpc).toHaveBeenCalledWith("shortcut_quick_add", {
      p_token_hash: hash,
      p_date: "2026-12-01",
      p_meal: "lunch",
      p_name: "Office lunch",
      p_kcal: 650,
      p_protein: 30,
      p_carbs: 0,
      p_fat: 0,
    });
  });
});

describe("POST /api/shortcuts/health", () => {
  it("syncs the day's active energy and weight", async () => {
    const r = await json(await call(health.POST, { activeKcal: "512.66", weightKg: 79.2, date: "2026-12-01" }));
    expect(r).toMatchObject({ status: 200, message: "Synced 2026-12-01: 513 kcal active, 79.2 kg." });
    expect(rpc).toHaveBeenCalledWith("shortcut_health_sync", {
      p_token_hash: hash,
      p_date: "2026-12-01",
      p_active_kcal: 512.7,
      p_weight_kg: 79.2,
      p_steps: null,
      p_workouts: [],
    });
  });

  it("an empty weight from Health just syncs energy", async () => {
    await call(health.POST, { activeKcal: 300, weightKg: "", date: "2026-12-01" });
    expect(rpc).toHaveBeenCalledWith("shortcut_health_sync", expect.objectContaining({ p_active_kcal: 300, p_weight_kg: null }));
  });

  it("sends steps and Apple Watch workouts, dated in the token's time zone", async () => {
    const r = await json(
      await call(health.POST, {
        activeKcal: 640,
        steps: "9812",
        workouts: [{ type: "Badminton", start: "2026-12-01T18:00:00+05:30", minutes: "62 min", kcal: "455" }],
        date: "2026-12-01",
      }),
    );
    expect(r).toMatchObject({ status: 200, message: "Synced 2026-12-01: 640 kcal active, 9,812 steps, 1 new workout." });
    const args = rpc.mock.calls.find((c) => c[0] === "shortcut_health_sync")![1] as { p_steps: number; p_workouts: Record<string, unknown>[] };
    expect(args.p_steps).toBe(9812);
    expect(args.p_workouts).toEqual([
      expect.objectContaining({ type: "badminton", name: "Badminton", performedOn: "2026-12-01", durationMin: 62, calories: 455, startedAt: "2026-12-01T12:30:00.000Z" }),
    ]);
  });

  it("rejects a body with nothing to sync, and too many workouts", async () => {
    expect((await call(health.POST, { steps: 100 })).status).toBe(400);
    const many = Array.from({ length: 31 }, () => ({ type: "Walking", start: "2026-12-01T08:00:00Z", minutes: 10 }));
    expect((await call(health.POST, { workouts: many })).status).toBe(400);
  });
});
