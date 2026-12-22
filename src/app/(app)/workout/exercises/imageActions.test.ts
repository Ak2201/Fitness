import { beforeEach, describe, expect, it, vi } from "vitest";

type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
const storage: {
  removed: string[][];
  listed: [string, unknown][];
  signed: [string, number][];
  files: string[];
  removeError: { name: string } | null;
} = { removed: [], listed: [], signed: [], files: [], removeError: null };
let respond: (op: Op) => { data?: unknown; error?: { code: string } | null };
const revalidated: string[] = [];

function fakeSupabase() {
  return {
    from(table: string) {
      const op: Op = { table, calls: [] };
      ops.push(op);
      const b: Record<string, unknown> = {};
      for (const m of ["select", "update", "eq", "not", "maybeSingle"]) {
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
          createSignedUrl: async (path: string, seconds: number) => {
            storage.signed.push([path, seconds]);
            return { data: { signedUrl: `https://x.test/${path}` }, error: null };
          },
        };
      },
    },
  };
}

vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fakeSupabase(), userId: U }) }));
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => revalidated.push(p) }));

const U = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const F = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const OLD = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const SLUG = "custom-sled-push";
const PATH = `${U}/exercises/${F}.jpg`;
const OLD_PATH = `${U}/exercises/${OLD}.jpg`;

const { setExerciseImage, removeExerciseImage, exerciseImageUrl } = await import("./imageActions");
const call = (op: Op | undefined, m: string) => op?.calls.find(([x]) => x === m)?.[1];
const find = (table: string, m: string) => ops.find((o) => o.table === table && call(o, m));

let current: { slug: string; image_path: string | null } | null;
beforeEach(() => {
  ops.length = 0;
  revalidated.length = 0;
  storage.removed = [];
  storage.listed = [];
  storage.signed = [];
  storage.files = [`${F}.jpg`];
  storage.removeError = null;
  current = { slug: SLUG, image_path: null };
  respond = (op) => {
    if (op.table === "exercises" && call(op, "update")) return { data: [{ slug: SLUG }] };
    if (op.table === "exercises") return { data: current };
    return {};
  };
});

describe("setExerciseImage", () => {
  it("saves the uploaded picture on your own custom exercise and refreshes the pages", async () => {
    expect(await setExerciseImage({ slug: SLUG, path: PATH })).toEqual({ ok: true });
    const update = find("exercises", "update");
    expect((call(update, "update")?.[0] as { image_path: string }).image_path).toBe(PATH);
    // Only your own rows: library rows have no user_id.
    expect(update?.calls).toContainEqual(["not", ["user_id", "is", null]]);
    expect(storage.listed).toEqual([[`${U}/exercises`, { search: `${F}.jpg`, limit: 1 }]]);
    expect(storage.removed).toEqual([]);
    expect(revalidated).toContain(`/workout/exercises/${SLUG}`);
  });

  it("removes the old file after replacing a picture", async () => {
    current = { slug: SLUG, image_path: OLD_PATH };
    expect(await setExerciseImage({ slug: SLUG, path: PATH })).toEqual({ ok: true });
    expect(storage.removed).toEqual([[OLD_PATH]]);
  });

  it("refuses a path in someone else's folder without touching anything", async () => {
    const other = `bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/exercises/${F}.jpg`;
    expect(await setExerciseImage({ slug: SLUG, path: other })).toEqual({ ok: false, error: "That picture couldn't be saved." });
    expect(ops).toEqual([]);
    expect(storage.removed).toEqual([]);
  });

  it("refuses library exercises and bad input", async () => {
    expect((await setExerciseImage({ slug: "barbell-back-squat", path: PATH })).ok).toBe(false);
    expect((await setExerciseImage({ slug: SLUG, path: `${U}/exercises/x.png` })).ok).toBe(false);
    expect((await setExerciseImage(null)).ok).toBe(false);
    expect(ops).toEqual([]);
  });

  it("removes the upload again when the exercise isn't yours or doesn't exist", async () => {
    current = null;
    expect(await setExerciseImage({ slug: SLUG, path: PATH })).toEqual({ ok: false, error: "That exercise wasn't found." });
    expect(storage.removed).toEqual([[PATH]]);
    expect(find("exercises", "update")).toBeUndefined();
  });

  it("says so when the upload never arrived", async () => {
    storage.files = [];
    expect(await setExerciseImage({ slug: SLUG, path: PATH })).toEqual({ ok: false, error: "The upload didn't finish. Please try again." });
    expect(find("exercises", "update")).toBeUndefined();
  });

  it("removes the upload when the save fails", async () => {
    respond = (op) => (call(op, "update") ? { error: { code: "23514" } } : { data: current });
    expect(await setExerciseImage({ slug: SLUG, path: PATH })).toEqual({ ok: false, error: "Couldn't save that. Please try again." });
    expect(storage.removed).toEqual([[PATH]]);
  });
});

describe("removeExerciseImage", () => {
  it("deletes the file, then clears the picture", async () => {
    current = { slug: SLUG, image_path: OLD_PATH };
    expect(await removeExerciseImage({ slug: SLUG })).toEqual({ ok: true });
    expect(storage.removed).toEqual([[OLD_PATH]]);
    expect(call(find("exercises", "update"), "update")?.[0]).toMatchObject({ image_path: null });
  });

  it("does nothing when there's no picture", async () => {
    expect(await removeExerciseImage({ slug: SLUG })).toEqual({ ok: true });
    expect(storage.removed).toEqual([]);
    expect(find("exercises", "update")).toBeUndefined();
  });

  it("keeps the picture when the file can't be deleted", async () => {
    current = { slug: SLUG, image_path: OLD_PATH };
    storage.removeError = { name: "StorageError" };
    expect((await removeExerciseImage({ slug: SLUG })).ok).toBe(false);
    expect(find("exercises", "update")).toBeUndefined();
  });
});

describe("exerciseImageUrl", () => {
  it("returns a 10-minute signed link for your picture", async () => {
    current = { slug: SLUG, image_path: OLD_PATH };
    expect(await exerciseImageUrl({ slug: SLUG })).toEqual({ ok: true, url: `https://x.test/${OLD_PATH}` });
    expect(storage.signed).toEqual([[OLD_PATH, 600]]);
  });

  it("returns no link when there's no picture or the slug isn't a custom one", async () => {
    expect(await exerciseImageUrl({ slug: SLUG })).toEqual({ ok: true, url: null });
    expect(await exerciseImageUrl({ slug: "plank" })).toEqual({ ok: true, url: null });
  });
});
