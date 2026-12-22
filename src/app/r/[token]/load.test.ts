import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

const logs: unknown[][] = [];
vi.mock("@/lib/log", () => ({ logFailure: (...a: unknown[]) => logs.push(a) }));
const { loadSharedRoutine } = await import("./load");

const TOKEN = `fr_${"b".repeat(43)}`;
const ROUTINE = {
  name: "Push day",
  notes: null,
  exercises: [{ exerciseSlug: "plank", exerciseName: "Plank", isCustom: false, position: 0, supersetGroup: null, restSeconds: 60, notes: null, sets: [{ type: "normal", durationSeconds: 30 }] }],
};
const client = (res: { data: unknown; error: { code: string } | null }) => {
  const rpc = vi.fn(async () => res);
  return { rpc } as unknown as Parameters<typeof loadSharedRoutine>[1] & { rpc: typeof rpc };
};

describe("loadSharedRoutine", () => {
  it("never calls the database for a malformed token", async () => {
    const c = client({ data: ROUTINE, error: null });
    expect(await loadSharedRoutine("fr_nope", c)).toEqual({ state: "missing" });
    expect(await loadSharedRoutine(`${TOKEN}x`, c)).toEqual({ state: "missing" });
    expect(c.rpc).not.toHaveBeenCalled();
  });

  it("asks shared_routine for the token's SHA-256 hash", async () => {
    const c = client({ data: ROUTINE, error: null });
    const r = await loadSharedRoutine(TOKEN, c);
    expect(c.rpc).toHaveBeenCalledWith("shared_routine", { p_token_hash: createHash("sha256").update(TOKEN).digest("hex") });
    expect(r.state).toBe("ok");
    if (r.state === "ok") expect(r.routine.exercises[0].sets[0].durationSeconds).toBe(30);
  });

  it("treats an unknown or revoked link (null) and an empty routine as missing", async () => {
    expect(await loadSharedRoutine(TOKEN, client({ data: null, error: null }))).toEqual({ state: "missing" });
    expect(await loadSharedRoutine(TOKEN, client({ data: { ...ROUTINE, exercises: [] }, error: null }))).toEqual({ state: "missing" });
  });

  it("reports a database error without logging the token", async () => {
    logs.length = 0;
    expect(await loadSharedRoutine(TOKEN, client({ data: null, error: { code: "PGRST301" } }))).toEqual({ state: "error" });
    expect(logs).toHaveLength(1);
    expect(JSON.stringify(logs)).not.toContain(TOKEN);
  });
});
