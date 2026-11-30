import { beforeEach, describe, expect, it, vi } from "vitest";

type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let tables: Record<string, unknown>;
const create = vi.fn();
let quota: string | null = "usage-1";

function fakeSupabase() {
  return {
    rpc: (name: string, args: unknown) => {
      ops.push({ table: `rpc:${name}`, calls: [["rpc", [args]]] });
      return Promise.resolve({ data: "program-1", error: null });
    },
    from(table: string) {
      const op: Op = { table, calls: [] };
      ops.push(op);
      const b: Record<string, unknown> = {};
      for (const m of ["select", "insert", "update", "upsert", "eq", "gte", "lte", "order", "limit", "maybeSingle", "single"]) {
        b[m] = (...args: unknown[]) => {
          op.calls.push([m, args]);
          return b;
        };
      }
      b.then = (resolve: (v: unknown) => void) => {
        const write = op.calls.find(([m]) => ["insert", "upsert"].includes(m));
        if (write) return resolve({ data: { id: table === "plans" ? "plan-2" : "adj-1", ...(write[1][0] as object), created_at: "2026-12-01T10:00:00Z" }, error: null });
        return resolve({ data: tables[table] ?? null, error: null });
      };
      return b;
    },
  };
}

vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fakeSupabase(), userId: "user-1" }) }));
vi.mock("@/lib/time/server", () => ({ getUserToday: async () => "2026-12-01" }));
vi.mock("@/lib/ai/client", () => ({ getAnthropic: () => ({ beta: { messages: { create } } }) }));
vi.mock("@/lib/ai/quota", () => ({ takeQuota: async () => quota, recordUsage: vi.fn() }));

const actions = await import("./adjustActions");
const { explainInCode } = await import("@/lib/adaptive/explain");

const plan = {
  id: "plan-1",
  version: 1,
  goal: "lose",
  start_weight_kg: 80,
  target_weight_kg: 72,
  target_body_fat_pct: null,
  weekly_rate_kg: 0.5,
  target_date: null,
  bmr: 1780,
  tdee: 2759,
  calorie_target: 2209,
  protein_g: 144,
  fat_g: 61,
  carb_g: 271,
  safety_flags: [],
  training_days: 4,
  minutes_per_session: 60,
  cardio_types: ["walking"],
  created_at: "2026-11-01T08:00:00Z",
};
const stalled = Array.from({ length: 28 }, (_, i) => ({ measured_on: new Date(Date.UTC(2026, 10, 4 + i)).toISOString().slice(0, 10), weight_kg: 80 }));
const food = Array.from({ length: 10 }, (_, i) => ({ logged_on: `2026-11-${String(20 + i).padStart(2, "0")}`, calories: 2200 }));
const find = (table: string, m: string) => ops.find((o) => o.table === table && o.calls.some(([x]) => x === m));
const arg = (op: Op | undefined, m: string) => op?.calls.find(([x]) => x === m)?.[1][0] as Record<string, unknown>;

beforeEach(() => {
  ops.length = 0;
  quota = "usage-1";
  create.mockReset().mockResolvedValue({ stop_reason: "end_turn", usage: {}, content: [{ type: "text", text: "Your weight has held steady, so try 150 kcal less." }] });
  vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test-key-123456");
  tables = { plans: plan, plan_adjustments: null, profiles: { sex: "male", date_of_birth: "1996-06-15", experience_level: "intermediate" }, body_metrics: stalled, food_logs: food };
});

describe("getWeeklyCheck", () => {
  it("decides in code (stalled → −150), stores it, and asks the AI only to explain the numbers", async () => {
    const c = await actions.getWeeklyCheck();
    expect(c).toMatchObject({ deltaKcal: -150, reason: "losing_too_slowly", currentTarget: 2209, newTarget: 2059, status: "suggested" });
    expect(c!.explanation).toMatch(/150 kcal less/);

    const params = create.mock.calls[0][0];
    expect(params).toMatchObject({ model: "claude-opus-5-5", fallbacks: "default", output_config: { effort: "low" } });
    expect(JSON.parse(params.messages[0].content)).toEqual({
      goal: "lose",
      observedKgPerWeek: 0,
      plannedKgPerWeek: -0.5,
      reason: "losing_too_slowly",
      currentTargetKcal: 2209,
      suggestedChangeKcal: -150,
      newTargetKcal: 2059,
    });
    expect(arg(find("plan_adjustments", "upsert"), "upsert")).toMatchObject({ plan_id: "plan-1", created_on: "2026-12-01", suggested_delta: -150 });
  });

  it("reuses this week's check instead of running again", async () => {
    tables.plan_adjustments = { id: "adj-0", created_on: "2026-11-28", suggested_delta: -100, reason: "losing_too_slowly", observed_kg_per_week: -0.3, planned_kg_per_week: -0.5, explanation: "Earlier", status: "suggested" };
    expect(await actions.getWeeklyCheck()).toMatchObject({ id: "adj-0", explanation: "Earlier" });
    expect(create).not.toHaveBeenCalled();
    expect(find("plan_adjustments", "upsert")).toBeUndefined();
  });

  it("falls back to a plain explanation when AI is off, over quota or declines", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect((await actions.getWeeklyCheck())!.explanation).toMatch(/lower your daily target by 150 kcal \(2,209 → 2,059\)/);
    expect(create).not.toHaveBeenCalled();
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test-key-123456");
    quota = null;
    expect((await actions.getWeeklyCheck())!.explanation).toMatch(/lower your daily target/);
    quota = "usage-1";
    create.mockResolvedValue({ stop_reason: "refusal", usage: {}, content: [] });
    expect((await actions.getWeeklyCheck())!.explanation).toMatch(/lower your daily target/);
  });

  it("reports 'not enough data' without storing anything", async () => {
    tables.body_metrics = stalled.slice(0, 3);
    expect(await actions.getWeeklyCheck()).toMatchObject({ reason: "not_enough_data", deltaKcal: 0, status: "info" });
    expect(find("plan_adjustments", "upsert")).toBeUndefined();
  });
});

describe("applyAdjustment", () => {
  const adj = { id: "11111111-1111-4111-8111-111111111111", plan_id: "plan-1", status: "suggested", suggested_delta: -150 };

  it("creates the next plan version with the new target, its program, and marks it applied", async () => {
    tables.plan_adjustments = adj;
    tables.body_metrics = { weight_kg: 79.5 };
    expect(await actions.applyAdjustment({ id: adj.id })).toEqual({ ok: true, planId: "plan-2" });
    expect(arg(find("plans", "insert"), "insert")).toMatchObject({ user_id: "user-1", version: 2, calorie_target: 2059, carb_g: 234, protein_g: 144 });
    expect(ops.some((o) => o.table === "rpc:create_program")).toBe(true);
    expect(arg(find("plan_adjustments", "update"), "update")).toEqual({ status: "applied", applied_plan_id: "plan-2" });
  });

  it("refuses stale or already-handled suggestions", async () => {
    tables.plan_adjustments = { ...adj, status: "applied" };
    expect(await actions.applyAdjustment({ id: adj.id })).toMatchObject({ ok: false });
    tables.plan_adjustments = { ...adj, plan_id: "older-plan" };
    expect(await actions.applyAdjustment({ id: adj.id })).toMatchObject({ ok: false, error: expect.stringMatching(/plan has changed/) });
    expect(find("plans", "insert")).toBeUndefined();
    expect(await actions.applyAdjustment({ id: "nope" })).toMatchObject({ ok: false });
  });
});

describe("explainInCode", () => {
  const d = { deltaKcal: 0 as const, reason: "intake_above_target" as const, observedKgPerWeek: -0.1, plannedKgPerWeek: -0.5, newTarget: 2209 };
  it("explains holds in plain words", () => {
    expect(explainInCode(d, 2209)).toMatch(/−0.10 kg\/week.*−0.50 kg\/week.*well above your target/);
    expect(explainInCode({ ...d, reason: "on_track" }, 2209)).toMatch(/on track/);
  });
});
