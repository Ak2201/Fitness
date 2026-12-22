import { describe, expect, it } from "vitest";
import { pinNoteSchema, restTimesSchema, supersetWithSchema } from "./liveWorkout";

const ID = "11111111-1111-4111-8111-111111111111";

describe("live workout inputs", () => {
  it("rest times: warm-up rest is optional, null means Off", () => {
    expect(restTimesSchema.safeParse({ id: ID, restSeconds: 90, remember: true }).success).toBe(true);
    expect(restTimesSchema.parse({ id: ID, restSeconds: 90, warmupRestSeconds: null, remember: false }).warmupRestSeconds).toBeNull();
    expect(restTimesSchema.safeParse({ id: ID, restSeconds: 90, warmupRestSeconds: 45, remember: false }).success).toBe(true);
    expect(restTimesSchema.safeParse({ id: ID, restSeconds: 90, warmupRestSeconds: 601, remember: false }).success).toBe(false);
    expect(restTimesSchema.safeParse({ id: ID, restSeconds: -1, remember: false }).success).toBe(false);
  });

  it("superset needs at least one other exercise id", () => {
    expect(supersetWithSchema.safeParse({ id: ID, withIds: [ID] }).success).toBe(true);
    expect(supersetWithSchema.safeParse({ id: ID, withIds: [] }).success).toBe(false);
    expect(supersetWithSchema.safeParse({ id: ID, withIds: ["x"] }).success).toBe(false);
  });

  it("pinned note: trimmed, up to 300 characters, null unpins", () => {
    expect(pinNoteSchema.parse({ id: ID, note: "  seat 4 " }).note).toBe("seat 4");
    expect(pinNoteSchema.safeParse({ id: ID, note: null }).success).toBe(true);
    expect(pinNoteSchema.safeParse({ id: ID, note: "x".repeat(301) }).success).toBe(false);
  });
});
