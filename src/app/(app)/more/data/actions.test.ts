import { beforeEach, describe, expect, it, vi } from "vitest";

const U = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
type Entry = { name: string; id: string | null };
/** A tiny fake bucket: folder → entries. Removing a file drops it from its folder's listing. */
let folders: Record<string, Entry[]>;
let listError: { name: string } | null;
let rpcCalls: string[];
let tables: Record<string, unknown[]>;
let signedPaths: string[][];

function fakeSupabase() {
  return {
    from(table: string) {
      const b = {
        select: () => b,
        order: () => b,
        not: () => b,
        then: (resolve: (v: unknown) => void) => resolve({ data: tables[table] ?? [], error: null }),
      };
      return b;
    },
    storage: {
      from: () => ({
        list: async (folder: string, opts: { limit: number }) => ({ data: listError ? null : (folders[folder] ?? []).slice(0, opts.limit), error: listError }),
        remove: async (paths: string[]) => {
          for (const p of paths) {
            const i = p.lastIndexOf("/");
            const folder = p.slice(0, i);
            folders[folder] = (folders[folder] ?? []).filter((e) => e.name !== p.slice(i + 1));
          }
          // Once a sub-folder is empty, Storage stops listing it in the parent.
          for (const sub of ["workouts", "exercises"]) {
            if ((folders[`${U}/${sub}`] ?? []).length === 0) folders[U] = (folders[U] ?? []).filter((e) => e.name !== sub);
          }
          return { data: null, error: null };
        },
        createSignedUrls: async (paths: string[]) => {
          signedPaths.push(paths);
          return { data: paths.map((path) => ({ path, signedUrl: `https://signed.test/${path}` })), error: null };
        },
      }),
    },
    rpc: async (name: string) => {
      rpcCalls.push(name);
      return { error: null };
    },
    auth: { signOut: async () => ({ error: null }) },
  };
}

vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fakeSupabase(), userId: U }) }));
const { deleteAccount, photoDownloadLinks } = await import("./actions");

const files = (prefix: string, n: number): Entry[] => Array.from({ length: n }, (_, i) => ({ name: `${prefix}${i}.jpg`, id: `${prefix}${i}` }));

beforeEach(() => {
  folders = {};
  listError = null;
  rpcCalls = [];
  tables = {};
  signedPaths = [];
});

describe("deleteAccount", () => {
  it("removes workout photos and progress photos (more than one page), then the account", async () => {
    folders[U] = [{ name: "workouts", id: null }, ...files("p", 150)];
    folders[`${U}/workouts`] = files("w", 3);
    expect(await deleteAccount({ confirm: "DELETE" })).toEqual({ ok: true });
    expect(folders[U]).toEqual([]);
    expect(folders[`${U}/workouts`]).toEqual([]);
    expect(rpcCalls).toEqual(["delete_my_account"]);
  });

  it("removes custom exercise pictures too", async () => {
    folders[U] = [{ name: "exercises", id: null }, ...files("p", 1)];
    folders[`${U}/exercises`] = files("e", 2);
    expect(await deleteAccount({ confirm: "DELETE" })).toEqual({ ok: true });
    expect(folders[`${U}/exercises`]).toEqual([]);
    expect(folders[U]).toEqual([]);
  });

  it("stops even if a sub-folder entry is still listed (it isn't a file)", async () => {
    folders[U] = [{ name: "something-else", id: null }, ...files("p", 2)];
    expect(await deleteAccount({ confirm: "DELETE" })).toEqual({ ok: true });
    expect(folders[U]).toEqual([{ name: "something-else", id: null }]);
    expect(rpcCalls).toEqual(["delete_my_account"]);
  });

  it("deletes nothing when the photos can't be listed", async () => {
    listError = { name: "StorageApiError" };
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await deleteAccount({ confirm: "DELETE" })).toMatchObject({ ok: false, error: expect.stringMatching(/nothing was deleted/) });
    expect(rpcCalls).toEqual([]);
  });

  it("needs DELETE typed exactly", async () => {
    expect(await deleteAccount({ confirm: "delete" })).toMatchObject({ ok: false });
    expect(rpcCalls).toEqual([]);
  });
});

describe("photoDownloadLinks", () => {
  it("includes workout photos (by workout date) after progress photos, in one signing call", async () => {
    tables.progress_photos = [{ taken_on: "2026-11-01", pose: "front", storage_path: `${U}/p.jpg` }];
    tables.workout_photos = [
      { storage_path: `${U}/workouts/a.jpg`, created_at: "2026-12-02T10:00:00Z", workout_logs: { performed_on: "2026-12-02" } },
      { storage_path: `${U}/workouts/b.jpg`, created_at: "2026-12-02T10:01:00Z", workout_logs: { performed_on: "2026-12-02" } },
    ];
    const r = await photoDownloadLinks();
    expect(r).toEqual({
      ok: true,
      files: [
        { name: "2026-11-01-front.jpg", url: `https://signed.test/${U}/p.jpg` },
        { name: "workouts/2026-12-02-1.jpg", url: `https://signed.test/${U}/workouts/a.jpg` },
        { name: "workouts/2026-12-02-2.jpg", url: `https://signed.test/${U}/workouts/b.jpg` },
      ],
    });
    expect(signedPaths).toHaveLength(1);
  });

  it("adds custom exercise pictures as exercises/<slug>.jpg", async () => {
    tables.exercises = [{ slug: "custom-sled-push", image_path: `${U}/exercises/x.jpg` }];
    expect(await photoDownloadLinks()).toEqual({
      ok: true,
      files: [{ name: "exercises/custom-sled-push.jpg", url: `https://signed.test/${U}/exercises/x.jpg` }],
    });
  });

  it("is empty without signing anything when there are no photos", async () => {
    expect(await photoDownloadLinks()).toEqual({ ok: true, files: [] });
    expect(signedPaths).toEqual([]);
  });
});
