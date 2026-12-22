import { beforeEach, describe, expect, it, vi } from "vitest";

type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
const storage: { removed: string[][]; listed: [string, unknown][]; files: string[]; removeError: { name: string } | null } = { removed: [], listed: [], files: [], removeError: null };
let respond: (op: Op) => { data?: unknown; error?: { code: string } | null; count?: number };
const revalidated: string[] = [];

function fakeSupabase() {
  return {
    from(table: string) {
      const op: Op = { table, calls: [] };
      ops.push(op);
      const b: Record<string, unknown> = {};
      for (const m of ["select", "insert", "delete", "eq", "maybeSingle"]) {
        b[m] = (...args: unknown[]) => {
          op.calls.push([m, args]);
          return b;
        };
      }
      b.then = (resolve: (v: unknown) => void) => resolve({ data: null, error: null, ...respond(op) });
      return b;
    },
    storage: {
      from: (bucket: string) => {
        expect(bucket).toBe("progress-photos");
        return {
          remove: async (paths: string[]) => {
            storage.removed.push(paths);
            return { data: null, error: storage.removeError };
          },
          list: async (folder: string, opts: unknown) => {
            storage.listed.push([folder, opts]);
            return { data: storage.files.map((name) => ({ name, id: "f" })), error: null };
          },
        };
      },
    },
  };
}

vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fakeSupabase(), userId: U }) }));
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => revalidated.push(p) }));

const U = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const W = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const F = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const P = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const PATH = `${U}/workouts/${F}.jpg`;
const input = { workoutId: W, path: PATH, width: 1200, height: 1600 };

const { addWorkoutPhoto, deleteWorkoutPhoto } = await import("./photoActions");
const call = (op: Op | undefined, m: string) => op?.calls.find(([x]) => x === m)?.[1];
const find = (table: string, m: string) => ops.find((o) => o.table === table && call(o, m));

beforeEach(() => {
  ops.length = 0;
  revalidated.length = 0;
  storage.removed = [];
  storage.listed = [];
  storage.files = [`${F}.jpg`];
  storage.removeError = null;
  respond = (op) => {
    if (op.table === "workout_logs") return { data: { id: W, finished_at: "2027-01-20T04:30:00Z" } };
    if (op.table === "workout_photos" && call(op, "select")) return { count: 2 };
    return {};
  };
});

describe("addWorkoutPhoto", () => {
  it("records the uploaded file on a finished workout and refreshes the summary", async () => {
    expect(await addWorkoutPhoto(input)).toEqual({ ok: true });
    expect(call(find("workout_photos", "insert"), "insert")?.[0]).toEqual({ user_id: U, workout_log_id: W, storage_path: PATH, width: 1200, height: 1600 });
    expect(storage.listed).toEqual([[`${U}/workouts`, { search: `${F}.jpg`, limit: 1 }]]);
    expect(storage.removed).toEqual([]);
    expect(revalidated).toEqual([`/workout/history/${W}`]);
  });

  it("refuses a path in someone else's folder without touching anything", async () => {
    const other = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    expect(await addWorkoutPhoto({ ...input, path: `${other}/workouts/${F}.jpg` })).toMatchObject({ ok: false });
    expect(ops).toHaveLength(0);
    expect(storage.removed).toEqual([]);
  });

  it("rejects bad input before reading anything", async () => {
    expect(await addWorkoutPhoto({ ...input, path: `${U}/${F}.jpg` })).toMatchObject({ ok: false });
    expect(await addWorkoutPhoto({ ...input, width: -1 })).toMatchObject({ ok: false });
    expect(ops).toHaveLength(0);
  });

  it("stops at six photos and removes the extra upload", async () => {
    respond = (op) => (op.table === "workout_logs" ? { data: { id: W, finished_at: "2027-01-20T04:30:00Z" } } : { count: 6 });
    expect(await addWorkoutPhoto(input)).toEqual({ ok: false, error: "A workout can have up to 6 photos." });
    expect(find("workout_photos", "insert")).toBeUndefined();
    expect(storage.removed).toEqual([[PATH]]);
  });

  it("refuses a workout that is gone or still running, removing the upload", async () => {
    respond = () => ({ data: null });
    expect(await addWorkoutPhoto(input)).toMatchObject({ ok: false, error: expect.stringMatching(/no longer exists/) });
    respond = (op) => (op.table === "workout_logs" ? { data: { id: W, finished_at: null } } : { count: 0 });
    expect(await addWorkoutPhoto(input)).toMatchObject({ ok: false, error: expect.stringMatching(/finished/) });
    expect(storage.removed).toEqual([[PATH], [PATH]]);
    expect(find("workout_photos", "insert")).toBeUndefined();
  });

  it("says so when the upload isn't there", async () => {
    storage.files = [];
    expect(await addWorkoutPhoto(input)).toMatchObject({ ok: false, error: expect.stringMatching(/didn't finish/) });
    expect(find("workout_photos", "insert")).toBeUndefined();
  });

  it("removes the file when the row can't be saved", async () => {
    const base = respond;
    respond = (op) => (call(op, "insert") ? { error: { code: "23514" } } : base(op));
    expect(await addWorkoutPhoto(input)).toMatchObject({ ok: false });
    expect(storage.removed).toEqual([[PATH]]);
  });
});

describe("deleteWorkoutPhoto", () => {
  it("removes the file, then the row, and refreshes the workout", async () => {
    respond = (op) => (call(op, "maybeSingle") ? { data: { storage_path: PATH, workout_log_id: W } } : {});
    expect(await deleteWorkoutPhoto({ id: P })).toEqual({ ok: true });
    expect(storage.removed).toEqual([[PATH]]);
    expect(call(find("workout_photos", "delete"), "eq")).toEqual(["id", P]);
    expect(revalidated).toEqual([`/workout/history/${W}`]);
  });

  it("keeps the row when the file can't be removed", async () => {
    respond = (op) => (call(op, "maybeSingle") ? { data: { storage_path: PATH, workout_log_id: W } } : {});
    storage.removeError = { name: "StorageApiError" };
    expect(await deleteWorkoutPhoto({ id: P })).toMatchObject({ ok: false });
    expect(find("workout_photos", "delete")).toBeUndefined();
  });

  it("handles a photo that is already gone and bad ids", async () => {
    respond = () => ({ data: null });
    expect(await deleteWorkoutPhoto({ id: P })).toMatchObject({ ok: false, error: expect.stringMatching(/already gone/) });
    expect(await deleteWorkoutPhoto({ id: "nope" })).toMatchObject({ ok: false });
    expect(storage.removed).toEqual([]);
  });
});
