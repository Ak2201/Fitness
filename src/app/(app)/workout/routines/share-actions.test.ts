import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let respond: (op: Op) => { data?: unknown; error?: { code: string } | null };

function builder(op: Op) {
  const b: Record<string, unknown> = {};
  for (const m of ["select", "insert", "update", "delete", "eq", "is", "not", "in", "order", "limit", "maybeSingle", "single"]) {
    b[m] = (...args: unknown[]) => {
      op.calls.push([m, args]);
      return b;
    };
  }
  b.then = (resolve: (v: unknown) => void) => resolve({ data: null, error: null, ...respond(op) });
  return b;
}
const fake = {
  from(table: string) {
    const op: Op = { table, calls: [] };
    ops.push(op);
    return builder(op);
  },
  rpc(fn: string, args: unknown) {
    const op: Op = { table: `rpc:${fn}`, calls: [["rpc", [args]]] };
    ops.push(op);
    return builder(op);
  },
};

vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fake, userId: "user-1" }) }));
const revalidated: string[] = [];
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => revalidated.push(p) }));
const logs: unknown[][] = [];
vi.mock("@/lib/log", () => ({ logFailure: (...a: unknown[]) => logs.push(a) }));

const share = await import("./share-actions");
const explore = await import("./explore/actions");

const call = (op: Op | undefined, m: string) => op?.calls.find(([x]) => x === m)?.[1];
const opsOf = (table: string, m: string) => ops.filter((o) => o.table === table && call(o, m));
const ROUTINE = "33333333-3333-4333-8333-333333333333";
const FOLDER = "44444444-4444-4444-8444-444444444444";
const TOKEN = `fr_${"A".repeat(43)}`;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

const SHARED = {
  name: "Friend's push",
  notes: "Go hard",
  exercises: [
    { exerciseSlug: "barbell-bench-press", exerciseName: "Barbell Bench Press", isCustom: false, position: 0, supersetGroup: null, restSeconds: 120, notes: null, sets: [{ type: "normal", repMin: 6, repMax: 8 }] },
    { exerciseSlug: "custom-owner00001", exerciseName: "Landmine press", isCustom: true, position: 1, supersetGroup: null, restSeconds: 90, notes: null, sets: [{ type: "normal", weightKg: 20, reps: 10 }] },
    { exerciseSlug: "custom-owner00002", exerciseName: "Hollow hold", isCustom: true, position: 2, supersetGroup: null, restSeconds: 60, notes: null, sets: [{ type: "normal", durationSeconds: 30 }] },
  ],
};

beforeEach(() => {
  ops.length = 0;
  logs.length = 0;
  respond = (op) => {
    if (op.table === "routines" && call(op, "select")) return { data: { id: ROUTINE } };
    if (op.table === "rpc:save_routine") return { data: ROUTINE };
    if (op.table === "rpc:shared_routine") return { data: SHARED };
    if (op.table === "routine_folders" && call(op, "insert")) return { data: { id: FOLDER } };
    return {};
  };
});

describe("createRoutineShare", () => {
  it("rejects a bad id without touching the database", async () => {
    expect((await share.createRoutineShare({ routineId: "nope" })).ok).toBe(false);
    expect(ops).toHaveLength(0);
  });

  it("refuses a routine the user can't see", async () => {
    respond = () => ({ data: null });
    expect(await share.createRoutineShare({ routineId: ROUTINE })).toEqual({ ok: false, error: "That routine no longer exists." });
    expect(opsOf("routine_shares", "insert")).toHaveLength(0);
  });

  it("replaces any older link and stores only the token's hash", async () => {
    const r = await share.createRoutineShare({ routineId: ROUTINE });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const token = r.path.replace("/r/", "");
    expect(token).toMatch(/^fr_[A-Za-z0-9_-]{43}$/);
    const del = opsOf("routine_shares", "delete");
    expect(del).toHaveLength(1);
    expect(call(del[0], "eq")).toEqual(["routine_id", ROUTINE]);
    const row = call(opsOf("routine_shares", "insert")[0], "insert")?.[0] as Record<string, string>;
    expect(row).toEqual({ routine_id: ROUTINE, token_hash: sha(token) });
    expect(JSON.stringify(row)).not.toContain(token);
    expect(ops.findIndex((o) => call(o, "delete"))).toBeLessThan(ops.findIndex((o) => call(o, "insert")));
  });

  it("reports a failed insert without logging the token", async () => {
    respond = (op) => (op.table === "routines" ? { data: { id: ROUTINE } } : call(op, "insert") ? { error: { code: "42501" } } : {});
    const r = await share.createRoutineShare({ routineId: ROUTINE });
    expect(r.ok).toBe(false);
    expect(JSON.stringify(logs)).not.toMatch(/fr_/);
  });
});

describe("stopRoutineShare", () => {
  it("deletes every link of the routine", async () => {
    expect(await share.stopRoutineShare({ routineId: ROUTINE })).toEqual({ ok: true });
    expect(call(opsOf("routine_shares", "delete")[0], "eq")).toEqual(["routine_id", ROUTINE]);
  });
});

describe("saveSharedRoutine", () => {
  it("rejects a malformed token before any lookup", async () => {
    expect((await share.saveSharedRoutine({ token: "fr_short" })).ok).toBe(false);
    expect(ops).toHaveLength(0);
  });

  it("says the link no longer works when the share is gone", async () => {
    respond = () => ({ data: null });
    expect(await share.saveSharedRoutine({ token: TOKEN })).toEqual({ ok: false, error: "This link no longer works. Ask for a new one." });
  });

  it("looks the routine up by the token's hash, reuses a same-named custom exercise and creates the rest", async () => {
    const base = respond;
    respond = (op) => (op.table === "exercises" && call(op, "select") ? { data: [{ slug: "custom-mine000001", name: "landmine press", tracking_type: "weight_reps" }] } : base(op));
    const r = await share.saveSharedRoutine({ token: TOKEN });
    expect(r).toEqual({ ok: true, id: ROUTINE });
    expect(call(opsOf("rpc:shared_routine", "rpc")[0], "rpc")?.[0]).toEqual({ p_token_hash: sha(TOKEN) });

    const mine = opsOf("exercises", "select")[0];
    expect(mine.calls).toContainEqual(["eq", ["user_id", "user-1"]]);
    expect(mine.calls).toContainEqual(["is", ["archived_at", null]]);

    const created = call(opsOf("exercises", "insert")[0], "insert")?.[0] as Record<string, unknown>[];
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ name: "Hollow hold", tracking_type: "duration", user_id: "user-1", primary_muscle: "abs", equipment: "bodyweight" });
    expect(created[0].slug).toMatch(/^custom-[0-9a-f]{10}$/);

    const args = call(opsOf("rpc:save_routine", "rpc")[0], "rpc")?.[0] as { p_name: string; p_notes: string; p_folder_id: string | null; p_exercises: { exercise_slug: string; sets: unknown[] }[] };
    expect(args.p_name).toBe("Friend's push");
    expect(args.p_notes).toBeNull(); // notes and weights are never shared
    expect(args.p_exercises[1].sets).toEqual([{ type: "normal", reps: 10 }]);
    expect(args.p_folder_id).toBeNull();
    expect(args.p_exercises.map((e) => e.exercise_slug)).toEqual(["barbell-bench-press", "custom-mine000001", created[0].slug]);
    expect(args.p_exercises[2].sets).toEqual([{ type: "normal", durationSeconds: 30 }]);
  });

  it("skips the custom-exercise lookup when the routine has only library exercises", async () => {
    const base = respond;
    respond = (op) => (op.table === "rpc:shared_routine" ? { data: { ...SHARED, exercises: [SHARED.exercises[0]] } } : base(op));
    expect((await share.saveSharedRoutine({ token: TOKEN })).ok).toBe(true);
    expect(ops.filter((o) => o.table === "exercises")).toHaveLength(0);
  });

  it("stops when the new custom exercises can't be created", async () => {
    const base = respond;
    respond = (op) => (op.table === "exercises" && call(op, "insert") ? { error: { code: "42501" } } : base(op));
    expect((await share.saveSharedRoutine({ token: TOKEN })).ok).toBe(false);
    expect(opsOf("rpc:save_routine", "rpc")).toHaveLength(0);
  });
});

describe("saveProgramToRoutines", () => {
  it("refuses an unknown program without touching the database", async () => {
    expect((await explore.saveProgramToRoutines({ programId: "nope" })).ok).toBe(false);
    expect((await explore.saveProgramToRoutines({ programId: "../x" })).ok).toBe(false);
    expect(ops).toHaveLength(0);
  });

  it("creates a folder named after the program with one routine per day", async () => {
    const r = await explore.saveProgramToRoutines({ programId: "upper-lower-4" });
    expect(r).toEqual({ ok: true, folderId: FOLDER });
    expect(revalidated).toContain("/workout");
    expect(call(opsOf("routine_folders", "insert")[0], "insert")?.[0]).toMatchObject({ name: "Upper / lower, 4 days" });
    const saves = opsOf("rpc:save_routine", "rpc").map((o) => call(o, "rpc")?.[0] as { p_name: string; p_folder_id: string });
    expect(saves.map((s) => s.p_name)).toEqual(["Upper A (heavier)", "Lower A (heavier)", "Upper B (more reps)", "Lower B (more reps)"]);
    expect(saves.every((s) => s.p_folder_id === FOLDER)).toBe(true);
  });

  it("removes the folder and its routines again when a routine fails", async () => {
    let n = 0;
    const base = respond;
    respond = (op) => (op.table === "rpc:save_routine" ? (++n === 2 ? { error: { code: "23514" } } : { data: ROUTINE }) : base(op));
    expect((await explore.saveProgramToRoutines({ programId: "upper-lower-4" })).ok).toBe(false);
    expect(call(opsOf("routines", "delete")[0], "eq")).toEqual(["folder_id", FOLDER]);
    expect(call(opsOf("routine_folders", "delete")[0], "eq")).toEqual(["id", FOLDER]);
  });
});
