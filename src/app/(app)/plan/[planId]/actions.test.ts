import { beforeEach, describe, expect, it, vi } from "vitest";

type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let rows: Record<string, unknown>;

function fakeSupabase() {
  return {
    rpc(name: string, args: unknown) {
      ops.push({ table: `rpc:${name}`, calls: [["rpc", [name, args]]] });
      return Promise.resolve({ data: "program-1", error: null });
    },
    from(table: string) {
      const op: Op = { table, calls: [] };
      ops.push(op);
      const b: Record<string, unknown> = {};
      for (const m of ["select", "update", "eq", "maybeSingle"]) {
        b[m] = (...args: unknown[]) => {
          op.calls.push([m, args]);
          return b;
        };
      }
      b.then = (resolve: (v: unknown) => void) => resolve({ data: rows[table] ?? null, error: null });
      return b;
    },
  };
}

vi.mock("@/lib/auth/session", () => ({
  requireUser: async () => ({ supabase: fakeSupabase(), userId: "user-1", email: null }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  },
}));

const { generateProgram } = await import("./actions");

const PLAN_ID = "11111111-1111-4111-8111-111111111111";
const oldPlan = {
  id: PLAN_ID,
  goal: "lose",
  calorie_target: 2209,
  carb_g: 271,
  training_days: 4,
  minutes_per_session: 60,
  cardio_types: ["walking"],
  training_day_calories: null,
};

async function submit(planId: string) {
  const fd = new FormData();
  fd.set("planId", planId);
  try {
    await generateProgram(fd);
  } catch (e) {
    return (e as { url?: string }).url ?? null;
  }
  return null;
}

beforeEach(() => {
  ops.length = 0;
  rows = { plans: oldPlan, profiles: { experience_level: "intermediate", sex: "male" }, workout_programs: null };
});

describe("generateProgram", () => {
  it("rejects a malformed plan id without touching the database", async () => {
    expect(await submit("not-a-uuid")).toBe("/dashboard");
    expect(ops).toHaveLength(0);
  });

  it("does nothing if the plan isn't visible to this user", async () => {
    rows.plans = null;
    expect(await submit(PLAN_ID)).toBe("/dashboard");
    expect(ops.some((o) => o.table.startsWith("rpc:"))).toBe(false);
  });

  it("doesn't create a second program", async () => {
    rows.workout_programs = { id: "existing" };
    expect(await submit(PLAN_ID)).toBe(`/plan/${PLAN_ID}`);
    expect(ops.some((o) => o.table.startsWith("rpc:"))).toBe(false);
  });

  it("fills in day-type targets for old plans and creates the program", async () => {
    expect(await submit(PLAN_ID)).toBe(`/plan/${PLAN_ID}`);
    const update = ops.find((o) => o.table === "plans" && o.calls.some(([m]) => m === "update"));
    expect(update?.calls.find(([m]) => m === "update")?.[1][0]).toEqual({
      training_day_calories: 2397,
      rest_day_calories: 1957,
      training_day_carb_g: 318,
      rest_day_carb_g: 208,
    });
    const rpc = ops.find((o) => o.table === "rpc:create_program");
    const args = rpc!.calls[0][1][1] as { p_plan_id: string; p_program: { split: string } };
    expect(args).toMatchObject({ p_plan_id: PLAN_ID, p_program: { split: "upper_lower" } });
  });
});
