import { beforeEach, describe, expect, it, vi } from "vitest";

type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let responder: (op: Op) => { data: unknown; error: { code: string } | null };

function fakeSupabase() {
  return {
    rpc(name: string, args: unknown) {
      const op: Op = { table: `rpc:${name}`, calls: [["rpc", [name, args]]] };
      ops.push(op);
      return Promise.resolve(responder(op));
    },
    from(table: string) {
      const op: Op = { table, calls: [] };
      ops.push(op);
      const builder: Record<string, unknown> = {};
      for (const m of ["select", "update", "upsert", "insert", "eq", "order", "limit", "maybeSingle", "single"]) {
        builder[m] = (...args: unknown[]) => {
          op.calls.push([m, args]);
          return builder;
        };
      }
      builder.then = (resolve: (v: unknown) => void, reject: (e: unknown) => void) => Promise.resolve(responder(op)).then(resolve, reject);
      return builder;
    },
  };
}

vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fakeSupabase(), userId: "user-1", email: null }) }));

const { saveSchedule } = await import("./actions");

const plan = {
  id: "plan-1",
  version: 2,
  goal: "lose",
  start_weight_kg: 80,
  target_weight_kg: 72,
  target_body_fat_pct: null,
  weekly_rate_kg: 0.5,
  target_date: "2027-03-23",
  bmr: 1780,
  tdee: 2759,
  calorie_target: 2209,
  protein_g: 144,
  fat_g: 61,
  carb_g: 271,
  safety_flags: [],
  training_days: 4,
  minutes_per_session: 60,
  cardio_types: ["badminton"],
};
let savedSchedule: unknown = null;

const call = (op: Op | undefined, m: string) => op?.calls.find(([x]) => x === m)?.[1];
const opFor = (table: string, m: string) => ops.find((o) => o.table === table && call(o, m));

beforeEach(() => {
  ops.length = 0;
  savedSchedule = null;
  responder = (op) => {
    if (op.table === "training_schedule" && call(op, "select")) return { data: savedSchedule, error: null };
    if (op.table === "plans" && call(op, "insert")) return { data: { ...plan, ...(call(op, "insert")?.[0] as object), id: "plan-2" }, error: null };
    if (op.table === "plans") return { data: plan, error: null };
    if (op.table === "profiles") return { data: { sex: "male", experience_level: "intermediate" }, error: null };
    return { data: null, error: null };
  };
});

describe("saveSchedule", () => {
  it("rejects bad input without touching the database", async () => {
    expect(await saveSchedule({ gymDays: [], cardioTypes: [], cardioDays: {} })).toMatchObject({ ok: false });
    expect(await saveSchedule({ gymDays: [9], cardioTypes: [], cardioDays: {} })).toMatchObject({ ok: false });
    expect(ops).toHaveLength(0);
  });

  it("saves the days, creates the next plan version and builds the program on the chosen days", async () => {
    const r = await saveSchedule({ gymDays: [6, 1, 3], cardioTypes: ["badminton"], cardioDays: { badminton: [7] } });
    expect(r).toEqual({ ok: true, planId: "plan-2", changed: true });
    expect(call(opFor("training_schedule", "upsert"), "upsert")?.[0]).toEqual({ user_id: "user-1", gym_days: [1, 3, 6], cardio_days: { badminton: [7] } });
    expect(call(opFor("plans", "insert"), "insert")?.[0]).toMatchObject({ version: 3, training_days: 3, calorie_target: 2209, user_id: "user-1" });
    const rpc = ops.find((o) => o.table === "rpc:create_program");
    const [, args] = rpc!.calls[0][1] as [string, { p_plan_id: string; p_program: { sessions: { dayOfWeek: number }[]; cardio: { sessions: { dayOfWeek: number }[] } } }];
    expect(args.p_plan_id).toBe("plan-2");
    expect(args.p_program.sessions.map((s) => s.dayOfWeek)).toEqual([1, 3, 6]);
    expect(args.p_program.cardio.sessions.map((s) => s.dayOfWeek)).toEqual([7]);
  });

  it("does nothing more when the days didn't change", async () => {
    savedSchedule = { gym_days: [1, 2, 4, 5], cardio_days: { badminton: [6, 7] } };
    const r = await saveSchedule({ gymDays: [1, 2, 4, 5], cardioTypes: ["badminton"], cardioDays: { badminton: [6, 7] } });
    expect(r).toEqual({ ok: true, planId: "plan-1", changed: false });
    expect(opFor("plans", "insert")).toBeUndefined();
  });
});
