import { beforeEach, describe, expect, it, vi } from "vitest";

/** saveProfile with a fake Supabase: what reaches the update, and what the server works out itself. */
type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let current: Record<string, unknown> | null = { display_name: "Sam", date_of_birth: "1990-05-01", sex: "male", height_cm: 178 };
let updateError: { code: string } | null = null;
let watches: string[] = [];
const signOuts: unknown[] = [];

function builder(op: Op) {
  const b: Record<string, unknown> = {};
  for (const m of ["select", "update", "eq", "maybeSingle"]) {
    b[m] = (...args: unknown[]) => {
      op.calls.push([m, args]);
      return b;
    };
  }
  b.then = (resolve: (v: unknown) => void) => {
    const isUpdate = op.calls.some(([m]) => m === "update");
    if (op.table === "watch_devices") return resolve({ data: watches.map((id) => ({ id })), error: null });
    resolve(isUpdate ? { data: null, error: updateError } : { data: current, error: null });
  };
  return b;
}
const fake = {
  from(table: string) {
    const op: Op = { table, calls: [] };
    ops.push(op);
    return builder(op);
  },
  async rpc(fn: string, args: unknown) {
    signOuts.push([fn, args]);
    return { data: true, error: null };
  },
};
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fake, userId: "user-1" }) }));
vi.mock("@/lib/time/server", () => ({ getUserToday: async () => "2026-12-22" }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
const logFailure = vi.fn();
vi.mock("@/lib/log", () => ({ logFailure: (...a: unknown[]) => logFailure(...a) }));

const { saveProfile, forgetWatchesAfterPasswordChange } = await import("./actions");

const input = { displayName: "Sam", dateOfBirth: "1990-05-01", sex: "male", height: { unit: "cm", cm: 178 } };
const updateOp = () => ops.find((o) => o.calls.some(([m]) => m === "update"));
const updatePayload = () => updateOp()?.calls.find(([m]) => m === "update")?.[1][0] as Record<string, unknown> | undefined;

beforeEach(() => {
  ops.length = 0;
  current = { display_name: "Sam", date_of_birth: "1990-05-01", sex: "male", height_cm: 178 };
  updateError = null;
  revalidatePath.mockReset();
  logFailure.mockReset();
});

describe("saveProfile", () => {
  it("updates only the four profile columns on the user's own row", async () => {
    const r = await saveProfile({ ...input, displayName: "  Sammy ", id: "user-2", weight_unit: "lb", user_id: "user-2" });
    expect(r).toEqual({ ok: true, under18: false, bodyChanged: false });
    expect(updateOp()?.table).toBe("profiles");
    expect(updatePayload()).toEqual({ display_name: "Sammy", date_of_birth: "1990-05-01", sex: "male", height_cm: 178 });
    expect(updateOp()?.calls).toContainEqual(["eq", ["id", "user-1"]]);
    expect(revalidatePath).toHaveBeenCalledWith("/more/profile");
  });

  it("converts feet and inches to cm on the server and says the targets need recalculating", async () => {
    const r = await saveProfile({ ...input, height: { unit: "ftin", feet: 6, inches: 1 } });
    expect(updatePayload()?.height_cm).toBe(185.4);
    expect(r).toMatchObject({ ok: true, bodyChanged: true });
  });

  it("reports body changes from the stored row (numeric height as a string counts as the same)", async () => {
    current = { display_name: null, date_of_birth: "1990-05-01", sex: "male", height_cm: "178.0" };
    expect(await saveProfile(input)).toMatchObject({ bodyChanged: false });
    expect(await saveProfile({ ...input, sex: "female" })).toMatchObject({ bodyChanged: true });
    expect(await saveProfile({ ...input, dateOfBirth: "1990-05-02" })).toMatchObject({ bodyChanged: true });
  });

  it("flags but saves an under-18 date of birth", async () => {
    const r = await saveProfile({ ...input, dateOfBirth: "2010-03-01" });
    expect(r).toMatchObject({ ok: true, under18: true, bodyChanged: true });
    expect(updatePayload()?.date_of_birth).toBe("2010-03-01");
  });

  it("rejects bad input without touching the database", async () => {
    const r = await saveProfile({ ...input, dateOfBirth: "2020-01-01", height: { unit: "cm", cm: 300 } });
    expect(r).toMatchObject({ ok: false, fieldErrors: { dateOfBirth: expect.any(String), height: expect.any(String) } });
    expect(ops).toHaveLength(0);
    expect(await saveProfile(null)).toMatchObject({ ok: false });
  });

  it("logs a failed save without values and says so", async () => {
    updateError = { code: "23514" };
    const r = await saveProfile(input);
    expect(r).toEqual({ ok: false, error: "Couldn't save that. Please try again." });
    expect(logFailure).toHaveBeenCalledWith("profile", "save", updateError);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("won't empty a body detail that is already set (the plan needs it), but allows clearing the name", async () => {
    const r = await saveProfile({ displayName: "", dateOfBirth: "", sex: null, height: null });
    expect(r).toMatchObject({ ok: false, fieldErrors: { dateOfBirth: expect.any(String), sex: expect.any(String), height: expect.any(String) } });
    expect(updateOp()).toBeUndefined();
    current = { display_name: "Sam", date_of_birth: null, sex: null, height_cm: null };
    expect(await saveProfile({ displayName: "", dateOfBirth: "", sex: null, height: null })).toMatchObject({ ok: true });
    expect(updatePayload()).toEqual({ display_name: null, date_of_birth: null, sex: null, height_cm: null });
  });

  it("fails cleanly if the profile row can't be read", async () => {
    current = null;
    expect(await saveProfile(input)).toMatchObject({ ok: false });
    expect(updateOp()).toBeUndefined();
  });
});

describe("forgetWatchesAfterPasswordChange", () => {
  it("signs out every watch and Shortcut key of the user through watch_sign_out", async () => {
    watches = ["d1", "d2"];
    signOuts.length = 0;
    expect(await forgetWatchesAfterPasswordChange()).toEqual({ removed: 2 });
    expect(signOuts).toEqual([
      ["watch_sign_out", { p_device_id: "d1" }],
      ["watch_sign_out", { p_device_id: "d2" }],
    ]);
    watches = [];
    expect(await forgetWatchesAfterPasswordChange()).toEqual({ removed: 0 });
  });
});
