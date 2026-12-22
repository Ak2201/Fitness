import { beforeEach, describe, expect, it, vi } from "vitest";

type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let respond: (op: Op) => { data?: unknown; error?: { code: string } | null; count?: number | null };
const revalidated: string[] = [];

function fakeSupabase() {
  return {
    from(table: string) {
      const op: Op = { table, calls: [] };
      ops.push(op);
      const b: Record<string, unknown> = {};
      for (const m of ["select", "insert", "update", "eq", "is", "not", "maybeSingle"]) {
        b[m] = (...args: unknown[]) => {
          op.calls.push([m, args]);
          return b;
        };
      }
      b.then = (resolve: (v: unknown) => void) => resolve({ data: null, error: null, count: null, ...respond(op) });
      return b;
    },
  };
}

vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fakeSupabase(), userId: "user-1" }) }));
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => revalidated.push(p) }));

const { setExerciseArchived, updateCustomExercise } = await import("./actions");

const call = (op: Op | undefined, m: string) => op?.calls.find(([x]) => x === m)?.[1];
const find = (table: string, m: string) => ops.find((o) => o.table === table && call(o, m));
const SLUG = "custom-0a1b2c3d4e";
const edit = {
  slug: SLUG,
  name: "Landmine Press",
  primaryMuscle: "shoulders",
  secondaryMuscles: ["triceps"],
  equipment: "barbell",
  mechanic: "compound",
  trackingType: "weight_reps",
};

beforeEach(() => {
  ops.length = 0;
  revalidated.length = 0;
  respond = () => ({});
});

describe("updateCustomExercise", () => {
  it("rejects invalid input before touching the database", async () => {
    expect(await updateCustomExercise({ ...edit, slug: "barbell-bench-press" })).toMatchObject({ ok: false });
    expect(await updateCustomExercise({ ...edit, secondaryMuscles: ["shoulders"] })).toMatchObject({ ok: false, fieldErrors: { secondaryMuscles: expect.any(String) } });
    expect(ops).toHaveLength(0);
  });

  it("writes the edit with a pattern worked out on the server, scoped to custom rows", async () => {
    respond = (op) => {
      if (call(op, "maybeSingle")) return { data: { slug: SLUG, tracking_type: "weight_reps" } };
      if (call(op, "update")) return { data: [{ slug: SLUG }] };
      return {};
    };
    expect(await updateCustomExercise({ ...edit, pattern: "squat" })).toEqual({ ok: true });
    const update = find("exercises", "update");
    expect(call(update, "update")?.[0]).toMatchObject({
      name: "Landmine Press",
      primary_muscle: "shoulders",
      secondary_muscles: ["triceps"],
      pattern: "vertical_push",
      tracking_type: "weight_reps",
    });
    expect(call(update, "not")).toEqual(["user_id", "is", null]);
    // Same tracking type: no usage lookups needed.
    expect(ops.some((o) => o.table === "workout_sets")).toBe(false);
    expect(revalidated).toContain(`/workout/exercises/${SLUG}`);
  });

  it("refuses to change how it's measured once sets are logged", async () => {
    respond = (op) => {
      if (call(op, "maybeSingle")) return { data: { slug: SLUG, tracking_type: "weight_reps" } };
      if (op.table === "workout_sets") return { count: 4 };
      if (op.table === "routine_exercises") return { count: 0 };
      return {};
    };
    expect(await updateCustomExercise({ ...edit, trackingType: "duration" })).toMatchObject({ ok: false, fieldErrors: { trackingType: expect.any(String) } });
    expect(find("exercises", "update")).toBeUndefined();
  });

  it("allows a new tracking type while nothing uses the exercise", async () => {
    respond = (op) => {
      if (call(op, "maybeSingle")) return { data: { slug: SLUG, tracking_type: "weight_reps" } };
      if (op.table === "workout_sets" || op.table === "routine_exercises") return { count: 0 };
      if (call(op, "update")) return { data: [{ slug: SLUG }] };
      return {};
    };
    expect(await updateCustomExercise({ ...edit, trackingType: "duration" })).toEqual({ ok: true });
    expect(call(find("exercises", "update"), "update")?.[0]).toMatchObject({ tracking_type: "duration" });
  });

  it("reports not found for someone else's (RLS-hidden) exercise", async () => {
    respond = () => ({ data: null });
    expect(await updateCustomExercise(edit)).toMatchObject({ ok: false, error: expect.stringMatching(/wasn't found/) });
    expect(find("exercises", "update")).toBeUndefined();
  });
});

describe("setExerciseArchived", () => {
  it("archives with a timestamp and restores with null", async () => {
    respond = (op) => (call(op, "update") ? { data: [{ slug: SLUG }] } : {});
    expect(await setExerciseArchived({ slug: SLUG, archived: true })).toEqual({ ok: true });
    expect(call(find("exercises", "update"), "update")?.[0]).toEqual({ archived_at: expect.any(String) });
    ops.length = 0;
    expect(await setExerciseArchived({ slug: SLUG, archived: false })).toEqual({ ok: true });
    expect(call(find("exercises", "update"), "update")?.[0]).toEqual({ archived_at: null });
  });

  it("treats an update that matched no rows (RLS) as not found", async () => {
    respond = () => ({ data: [] });
    expect(await setExerciseArchived({ slug: SLUG, archived: true })).toMatchObject({ ok: false });
  });

  it("never touches library exercises", async () => {
    expect(await setExerciseArchived({ slug: "push-up", archived: true })).toMatchObject({ ok: false });
    expect(ops).toHaveLength(0);
  });
});
