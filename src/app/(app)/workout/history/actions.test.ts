import { beforeEach, describe, expect, it, vi } from "vitest";

type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let respond: (op: Op) => { data?: unknown; error?: { code: string } | null };
const revalidated: string[] = [];

const removedFiles: string[][] = [];
function fakeSupabase() {
  return {
    storage: {
      from: () => ({
        remove: async (paths: string[]) => {
          removedFiles.push(paths);
          return { data: null, error: null };
        },
      }),
    },
    from(table: string) {
      const op: Op = { table, calls: [] };
      ops.push(op);
      const b: Record<string, unknown> = {};
      for (const m of ["select", "update", "delete", "eq", "is", "not", "maybeSingle", "single"]) {
        b[m] = (...args: unknown[]) => {
          op.calls.push([m, args]);
          return b;
        };
      }
      b.then = (resolve: (v: unknown) => void) => resolve({ data: null, error: null, ...respond(op) });
      return b;
    },
  };
}

vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fakeSupabase(), userId: "user-1" }) }));
vi.mock("@/lib/time/server", () => ({ getUserToday: async () => "2027-01-26", getUserTimeZone: async () => "Asia/Kolkata" }));
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => revalidated.push(p) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  },
}));

const { deleteWorkout, updateWorkoutDetails } = await import("./actions");

const call = (op: Op | undefined, m: string) => op?.calls.find(([x]) => x === m)?.[1];
const find = (table: string, m: string) => ops.find((o) => o.table === table && call(o, m));
const WORKOUT = "22222222-2222-4222-8222-222222222222";
// 20 Jan 2027, 09:00–10:00 in India (03:30–04:30 UTC).
const STORED = { id: WORKOUT, performed_on: "2027-01-20", started_at: "2027-01-20T03:30:00+00:00", finished_at: "2027-01-20T04:30:00+00:00", duration_seconds: 3600 };
const form = { workoutId: WORKOUT, name: "Push day", notes: "Felt strong", date: "2027-01-20", startTime: "09:00", durationMinutes: 60 };

beforeEach(() => {
  ops.length = 0;
  revalidated.length = 0;
  removedFiles.length = 0;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-26T12:00:00Z"));
  respond = (op) => {
    if (op.table === "workout_logs" && call(op, "update")) return { data: { id: WORKOUT } };
    if (op.table === "workout_logs") return { data: STORED };
    return {};
  };
});

describe("updateWorkoutDetails", () => {
  it("saves title and notes, keeping the logged times when they weren't changed", async () => {
    expect(await updateWorkoutDetails(form)).toEqual({ ok: true, id: WORKOUT });
    const upd = find("workout_logs", "update");
    expect(call(upd, "update")?.[0]).toEqual({ name: "Push day", notes: "Felt strong" });
    // Only a finished workout can be changed, and finished_at is never cleared.
    expect(call(upd, "not")).toEqual(["finished_at", "is", null]);
    expect(revalidated).toEqual(expect.arrayContaining(["/workout", "/dashboard", "/progress"]));
  });

  it("saves a trimmed place, clears it when emptied and leaves it alone when not sent", async () => {
    await updateWorkoutDetails({ ...form, place: "  Home  gym " });
    expect(call(find("workout_logs", "update"), "update")?.[0]).toEqual({ name: "Push day", notes: "Felt strong", place: "Home gym" });
    ops.length = 0;
    await updateWorkoutDetails({ ...form, place: "" });
    expect(call(find("workout_logs", "update"), "update")?.[0]).toEqual({ name: "Push day", notes: "Felt strong", place: null });
    ops.length = 0;
    expect(await updateWorkoutDetails({ ...form, place: "x".repeat(61) })).toMatchObject({ ok: false, fieldErrors: { place: expect.any(String) } });
    expect(ops).toHaveLength(0);
  });

  it("works out new start, finish, date and duration in the user's time zone", async () => {
    expect(await updateWorkoutDetails({ ...form, date: "2027-01-19", startTime: "18:30", durationMinutes: 75, notes: "" })).toMatchObject({ ok: true });
    expect(call(find("workout_logs", "update"), "update")?.[0]).toEqual({
      name: "Push day",
      notes: null,
      performed_on: "2027-01-19",
      started_at: "2027-01-19T13:00:00.000Z",
      finished_at: "2027-01-19T14:15:00.000Z",
      duration_seconds: 4500,
    });
  });

  it("refuses future dates and over-long durations without writing", async () => {
    expect(await updateWorkoutDetails({ ...form, date: "2027-01-27" })).toMatchObject({ ok: false, fieldErrors: { date: expect.stringMatching(/future/) } });
    expect(await updateWorkoutDetails({ ...form, durationMinutes: 1500 })).toMatchObject({ ok: false, fieldErrors: { durationMinutes: expect.any(String) } });
    // 26 Jan, 17:00 in India is 11:30 UTC; 60 minutes would end after "now" (12:00 UTC).
    expect(await updateWorkoutDetails({ ...form, date: "2027-01-26", startTime: "17:00" })).toMatchObject({ ok: false, fieldErrors: { durationMinutes: expect.stringMatching(/future/) } });
    expect(find("workout_logs", "update")).toBeUndefined();
  });

  it("won't edit a workout that's still in progress, or one that isn't yours/doesn't exist", async () => {
    respond = (op) => (op.table === "workout_logs" ? { data: { ...STORED, finished_at: null } } : {});
    expect(await updateWorkoutDetails(form)).toMatchObject({ ok: false, error: expect.stringMatching(/Finish/) });
    respond = () => ({ data: null }); // RLS hides other users' rows
    expect(await updateWorkoutDetails(form)).toMatchObject({ ok: false, error: expect.stringMatching(/no longer exists/) });
    expect(find("workout_logs", "update")).toBeUndefined();
  });

  it("rejects bad input with field errors", async () => {
    expect(await updateWorkoutDetails({ ...form, name: "" })).toMatchObject({ ok: false, fieldErrors: { name: expect.any(String) } });
    expect(await updateWorkoutDetails({ ...form, workoutId: "nope" })).toMatchObject({ ok: false });
    expect(ops).toHaveLength(0);
  });

  it("returns a friendly error when the database refuses", async () => {
    respond = (op) => (op.table === "workout_logs" && call(op, "update") ? { error: { code: "23514" } } : { data: STORED });
    expect(await updateWorkoutDetails({ ...form, durationMinutes: 30 })).toEqual({ ok: false, error: "Couldn't save that. Please try again." });
  });
});

describe("deleteWorkout", () => {
  it("deletes only a finished workout, refreshes derived pages and goes back to Workout", async () => {
    respond = (op) => (call(op, "delete") ? { data: [{ id: WORKOUT }] } : {});
    let url: string | null = null;
    try {
      await deleteWorkout({ id: WORKOUT });
    } catch (e) {
      url = (e as { url?: string }).url ?? null;
    }
    expect(url).toBe("/workout");
    const del = find("workout_logs", "delete");
    expect(call(del, "eq")).toEqual(["id", WORKOUT]);
    expect(call(del, "not")).toEqual(["finished_at", "is", null]);
    expect(revalidated).toContain("/workout");
    expect(removedFiles).toEqual([]); // no photos, no storage call
  });

  it("removes the workout's photo files after deleting it", async () => {
    respond = (op) =>
      op.table === "workout_photos" ? { data: [{ storage_path: "u/workouts/a.jpg" }, { storage_path: "u/workouts/b.jpg" }] } : call(op, "delete") ? { data: [{ id: WORKOUT }] } : {};
    await deleteWorkout({ id: WORKOUT }).catch(() => undefined);
    expect(call(find("workout_photos", "select"), "eq")).toEqual(["workout_log_id", WORKOUT]);
    expect(removedFiles).toEqual([["u/workouts/a.jpg", "u/workouts/b.jpg"]]);
  });

  it("keeps the photo files when the workout wasn't deleted", async () => {
    respond = (op) => (op.table === "workout_photos" ? { data: [{ storage_path: "u/workouts/a.jpg" }] } : { data: [] });
    expect(await deleteWorkout({ id: WORKOUT })).toMatchObject({ ok: false });
    expect(removedFiles).toEqual([]);
  });

  it("says so when nothing was deleted (in progress, gone, or someone else's)", async () => {
    respond = () => ({ data: [] });
    expect(await deleteWorkout({ id: WORKOUT })).toMatchObject({ ok: false, error: expect.stringMatching(/no longer exists/) });
    expect(revalidated).toHaveLength(0);
  });

  it("rejects a bad id without touching the database", async () => {
    expect(await deleteWorkout({ id: "x" })).toMatchObject({ ok: false });
    expect(ops).toHaveLength(0);
  });
});
