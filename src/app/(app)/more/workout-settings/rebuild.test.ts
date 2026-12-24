import { beforeEach, describe, expect, it, vi } from "vitest";
import { canDo, defaultsForPlace } from "@/lib/training/equipment";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import { buildProgram } from "@/lib/training/buildProgram";
import { programInputFromPlan } from "@/lib/plans/program";
import { parseWorkoutSettings, programPrefs } from "@/lib/workouts/settings";

/** rebuildPlanForEquipment (Phase 19): a new plan version with the same numbers, its program built with your equipment. */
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
      for (const m of ["select", "update", "upsert", "insert", "eq", "in", "order", "limit", "maybeSingle", "single"]) {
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
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
const logFailure = vi.fn();
vi.mock("@/lib/log", () => ({ logFailure: (...a: unknown[]) => logFailure(...a) }));

const { rebuildPlanForEquipment } = await import("./actions");

const plan = {
  id: "plan-1",
  version: 3,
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
  cardio_types: ["walking"],
};
let currentPlan: typeof plan | null = plan;
let settings: Record<string, unknown> = { equipment: { place: "home_gym" } };
let rpcError: { code: string } | null = null;
let storedSlugs: Record<number, string[]> | null = null;

const call = (op: Op | undefined, m: string) => op?.calls.find(([x]) => x === m)?.[1];

beforeEach(() => {
  ops.length = 0;
  currentPlan = plan;
  settings = { equipment: { place: "home_gym" } };
  rpcError = null;
  storedSlugs = null;
  revalidatePath.mockReset();
  logFailure.mockReset();
  responder = (op) => {
    if (op.table === "rpc:create_program") return { data: "prog-1", error: rpcError };
    if (op.table === "workout_programs") return { data: storedSlugs ? { id: "prog-0" } : null, error: null };
    if (op.table === "program_sessions")
      return { data: Object.keys(storedSlugs ?? {}).map((d) => ({ id: `s${d}`, day_of_week: Number(d) })), error: null };
    if (op.table === "program_exercises")
      return {
        data: Object.entries(storedSlugs ?? {}).flatMap(([d, list]) => list.map((exercise_slug) => ({ session_id: `s${d}`, exercise_slug }))),
        error: null,
      };
    if (op.table === "training_schedule") return { data: { gym_days: [1, 2, 4, 5], cardio_days: {} }, error: null };
    if (op.table === "plans" && call(op, "insert")) return { data: { ...plan, ...(call(op, "insert")?.[0] as object), id: "plan-2" }, error: null };
    if (op.table === "plans") return { data: currentPlan, error: null };
    if (op.table === "profiles" && (call(op, "select")?.[0] as string).includes("workout_settings")) return { data: { workout_settings: settings }, error: null };
    if (op.table === "profiles") return { data: { sex: "female", experience_level: "intermediate" }, error: null };
    return { data: null, error: null };
  };
});

describe("rebuildPlanForEquipment", () => {
  it("creates the next plan version with the same numbers and a program that fits your equipment", async () => {
    expect(await rebuildPlanForEquipment()).toEqual({ ok: true, planId: "plan-2" });
    const insert = ops.find((o) => o.table === "plans" && call(o, "insert"))!;
    const row = call(insert, "insert")![0] as Record<string, unknown>;
    expect(row).toMatchObject({ user_id: "user-1", version: 4, calorie_target: 2209, training_days: 4, minutes_per_session: 60, cardio_types: ["walking"] });
    const rpc = ops.find((o) => o.table === "rpc:create_program")!;
    const [, args] = call(rpc, "rpc") as [string, { p_plan_id: string; p_program: { sessions: { dayOfWeek: number; exercises: { slug: string }[] }[] } }];
    expect(args.p_plan_id).toBe("plan-2");
    const sessions = args.p_program.sessions;
    expect(sessions.map((s) => s.dayOfWeek)).toEqual([1, 2, 4, 5]); // the saved gym days
    const first = sessions[0].exercises.slice(0, 3).map((e) => EXERCISES_BY_SLUG.get(e.slug)!);
    for (const e of first) expect(canDo(e, defaultsForPlace("home_gym")), e.slug).toBe(true);
    expect(revalidatePath).toHaveBeenCalledWith("/workout", "layout");
  });

  it("without a plan there's nothing to rebuild (nothing written)", async () => {
    currentPlan = null;
    expect(await rebuildPlanForEquipment()).toEqual({ ok: false, error: "There's no plan to rebuild yet." });
    expect(ops.some((o) => call(o, "insert") || o.table.startsWith("rpc:"))).toBe(false);
  });

  it("a failed program build is logged without details and the plan page offers a retry", async () => {
    rpcError = { code: "42501" };
    expect(await rebuildPlanForEquipment()).toEqual({ ok: true, planId: "plan-2" });
    expect(logFailure).toHaveBeenCalledWith("workout-settings", "rebuild-program", rpcError);
  });

  it("never touches routines", async () => {
    await rebuildPlanForEquipment();
    expect(ops.some((o) => o.table.startsWith("routine"))).toBe(false);
  });

  it("doesn't add a version when the rebuilt program would use the same exercises", async () => {
    const program = buildProgram({
      ...programInputFromPlan(plan, "intermediate", { gymDays: [1, 2, 4, 5], cardioDays: {} }),
      ...programPrefs(parseWorkoutSettings(settings)),
    });
    storedSlugs = Object.fromEntries(program.sessions.map((s) => [s.dayOfWeek, s.exercises.map((e) => e.slug)]));
    expect(await rebuildPlanForEquipment()).toEqual({ ok: true, planId: "plan-1", unchanged: true });
    expect(ops.some((o) => call(o, "insert") || o.table.startsWith("rpc:"))).toBe(false);

    storedSlugs = { ...storedSlugs, 1: ["leg-press"] }; // different → rebuilt
    expect(await rebuildPlanForEquipment()).toEqual({ ok: true, planId: "plan-2" });
  });
});
