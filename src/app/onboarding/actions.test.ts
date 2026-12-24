import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OnboardingValues } from "@/lib/validation/onboarding";

/** Records every Supabase query the action builds and answers each with a canned result. */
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
      builder.then = (resolve: (v: unknown) => void, reject: (e: unknown) => void) =>
        Promise.resolve(responder(op)).then(resolve, reject);
      return builder;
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

const { createPlan } = await import("./actions");

const valid: OnboardingValues = {
  displayName: "Arun",
  dateOfBirth: "1996-06-15",
  sex: "male",
  heightCm: 180,
  activityLevel: "moderate",
  weightKg: 80,
  goal: "lose",
  targetType: "weight",
  targetWeightKg: 72,
  timelineWeeks: 16,
  trainingDays: 4,
  gymDays: [1, 2, 4, 5],
  minutesPerSession: 60,
  experienceLevel: "intermediate",
  trainingFocus: "muscle",
  cardioTypes: ["walking"],
};

const call = (op: Op | undefined, method: string) => op?.calls.find(([m]) => m === method)?.[1];
const opFor = (table: string, method: string) => ops.find((o) => o.table === table && call(o, method));

async function run(values: unknown, today = "2026-12-01") {
  try {
    return { result: await createPlan(values, today), redirectedTo: null };
  } catch (e) {
    const url = (e as { url?: string }).url;
    if (!url) throw e;
    return { result: null, redirectedTo: url };
  }
}

beforeEach(() => {
  ops.length = 0;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
  responder = (op) => {
    if (op.table === "plans" && call(op, "insert")) return { data: { id: "plan-123" }, error: null };
    if (op.table === "plans") return { data: { version: 2 }, error: null }; // latest existing version
    return { data: null, error: null };
  };
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("createPlan", () => {
  it("saves profile, weigh-in and the next plan version, then redirects to the review page", async () => {
    const { redirectedTo } = await run(valid);
    expect(redirectedTo).toBe("/plan/plan-123");

    expect(call(opFor("profiles", "update"), "update")?.[0]).toMatchObject({
      display_name: "Arun",
      date_of_birth: "1996-06-15",
      height_cm: 180,
      activity_level: "moderate",
      experience_level: "intermediate",
    });
    expect(call(opFor("profiles", "update"), "eq")).toEqual(["id", "user-1"]);

    expect(call(opFor("body_metrics", "upsert"), "upsert")).toEqual([
      { user_id: "user-1", measured_on: "2026-12-01", weight_kg: 80, body_fat_pct: null },
      { onConflict: "user_id,measured_on" },
    ]);

    const insert = call(opFor("plans", "insert"), "insert")?.[0];
    expect(insert).toMatchObject({ user_id: "user-1", version: 3, calorie_target: 2209, protein_g: 144 });
  });

  it("stores training/rest-day targets and creates the weekly program for the new plan", async () => {
    await run(valid);
    expect(call(opFor("plans", "insert"), "insert")?.[0]).toMatchObject({
      training_day_calories: 2397,
      rest_day_calories: 1957,
      training_day_carb_g: 318,
      rest_day_carb_g: 208,
    });

    const rpc = ops.find((o) => o.table === "rpc:create_program");
    const [, args] = rpc!.calls[0][1] as [string, { p_plan_id: string; p_program: { split: string; sessions: { name: string }[] } }];
    expect(args.p_plan_id).toBe("plan-123");
    expect(args.p_program.split).toBe("upper_lower");
    expect(args.p_program.sessions.map((s) => s.name)).toEqual(["Upper A", "Lower A", "Upper B", "Lower B"]);
  });

  it("stores the training focus and builds the program with it (Phase 19); missing focus means Muscle", async () => {
    type Args = [string, { p_program: { sessions: { kind: string; exercises: { repMin: number; repMax: number; restSeconds: number }[] }[] } }];
    const firstLift = () => {
      const [, args] = ops.find((o) => o.table === "rpc:create_program")!.calls[0][1] as Args;
      return args.p_program.sessions.find((s) => s.kind === "lifting")!.exercises[0];
    };

    await run({ ...valid, trainingFocus: "strength" });
    expect(call(opFor("plans", "insert"), "insert")?.[0]).toMatchObject({ training_focus: "strength" });
    expect(firstLift()).toMatchObject({ repMin: 3, repMax: 5, restSeconds: 180 });

    ops.length = 0;
    await run({ ...valid, trainingFocus: undefined });
    expect(call(opFor("plans", "insert"), "insert")?.[0]).toMatchObject({ training_focus: "muscle" });
    expect(firstLift()).toMatchObject({ repMin: 6, repMax: 8, restSeconds: 150 });
  });

  it("rejects an unknown training focus", async () => {
    const { result } = await run({ ...valid, trainingFocus: "cardio" });
    expect(result?.fieldErrors?.trainingFocus).toBeDefined();
    expect(ops.find((o) => o.table === "plans" && call(o, "insert"))).toBeUndefined();
  });

  it("saves the chosen gym and cardio days and builds the program on them", async () => {
    await run({ ...valid, gymDays: [5, 1, 2, 4], cardioTypes: ["badminton"], cardioDays: { badminton: [7, 6], walking: [1] } });
    expect(call(opFor("training_schedule", "upsert"), "upsert")).toEqual([
      { user_id: "user-1", gym_days: [1, 2, 4, 5], cardio_days: { badminton: [6, 7] } },
      { onConflict: "user_id" },
    ]);
    const rpc = ops.find((o) => o.table === "rpc:create_program");
    const [, args] = rpc!.calls[0][1] as [string, { p_program: { cardio: { sessions: { dayOfWeek: number; type: string }[] } } }];
    expect(args.p_program.cardio.sessions.map((c) => [c.dayOfWeek, c.type])).toEqual([[6, "badminton"], [7, "badminton"]]);
  });

  it("training days always follow the number of gym days picked", async () => {
    await run({ ...valid, trainingDays: 6, gymDays: [1, 3, 5] });
    expect(call(opFor("plans", "insert"), "insert")?.[0]).toMatchObject({ training_days: 3 });
  });

  it("still redirects to the plan if program creation fails (the page offers a retry)", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const base = responder;
    responder = (op) => (op.table === "rpc:create_program" ? { data: null, error: { code: "P0001" } } : base(op));
    const { redirectedTo } = await run(valid);
    expect(redirectedTo).toBe("/plan/plan-123");
    expect(JSON.stringify(spy.mock.calls)).toContain("P0001");
  });

  it("ignores numbers sent by the client and recomputes on the server", async () => {
    await run({ ...valid, calorieTarget: 500, calorie_target: 500, bmr: 1, proteinG: 999 });
    const insert = call(opFor("plans", "insert"), "insert")?.[0] as Record<string, unknown>;
    expect(insert.calorie_target).toBe(2209);
    expect(insert.bmr).toBe(1780);
    expect(insert.protein_g).toBe(144);
  });

  it("starts at version 1 when the user has no plan yet", async () => {
    const base = responder;
    responder = (op) =>
      op.table === "plans" && !call(op, "insert") ? { data: null, error: null } : base(op);
    await run(valid);
    expect((call(opFor("plans", "insert"), "insert")?.[0] as { version: number }).version).toBe(1);
  });

  it("returns field errors and writes nothing for invalid input", async () => {
    const { result } = await run({ ...valid, heightCm: 50, targetWeightKg: 90 });
    expect(result?.fieldErrors).toMatchObject({ heightCm: expect.any(String), targetWeightKg: expect.any(String) });
    expect(ops).toHaveLength(0);
  });

  it("ignores a client 'today' that isn't within a day of the server date", async () => {
    await run(valid, "2030-01-01");
    expect((call(opFor("body_metrics", "upsert"), "upsert")?.[0] as { measured_on: string }).measured_on).toBe(
      "2026-12-01",
    );
  });

  it("returns a generic error on DB failure and logs no health values", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    responder = (op) => (op.table === "body_metrics" ? { data: null, error: { code: "23514" } } : { data: null, error: null });

    const { result, redirectedTo } = await run(valid);
    expect(redirectedTo).toBeNull();
    expect(result).toEqual({ error: "We couldn't save your plan. Please try again." });
    expect(opFor("plans", "insert")).toBeUndefined();

    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).toContain("23514");
    for (const value of ["80", "180", "1996", "72", "Arun"]) expect(logged).not.toContain(value);
  });
});
