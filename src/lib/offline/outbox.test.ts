import { describe, expect, it, vi } from "vitest";
import type { SaveSetInput } from "@/lib/validation/workout";
import { enqueue, flushQueue, MAX_ATTEMPTS, removeKey, setKey, uploadBeforeLeaving, type QueuedSet } from "./outbox";

const input = (setNumber: number, reps = 8, workoutId = "w1"): SaveSetInput => ({
  workoutId,
  exerciseSlug: "barbell-bench-press",
  position: 1,
  setNumber,
  weightKg: 60,
  reps,
  rpe: null,
  setType: "normal",
});

describe("enqueue", () => {
  it("adds a set and keys it by workout, exercise and set number", () => {
    const q = enqueue([], input(1), 1000);
    expect(q).toHaveLength(1);
    expect(q[0].key).toBe("w1|barbell-bench-press|1");
    expect(setKey(input(1))).toBe(q[0].key);
  });

  it("a newer edit of the same set replaces the older one in place (only the latest is sent)", () => {
    let q = enqueue([], input(1, 8), 1);
    q = enqueue(q, input(2, 8), 2);
    q = enqueue(q, input(1, 10), 3);
    expect(q.map((x) => [x.input.setNumber, x.input.reps])).toEqual([
      [1, 10],
      [2, 8],
    ]);
    expect(q[0].attempts).toBe(0);
  });
});

describe("removeKey", () => {
  it("drops one set and reports whether it was queued", () => {
    const q = enqueue(enqueue([], input(1), 1), input(2), 2);
    const r = removeKey(q, setKey(input(1)));
    expect(r.removed).toBe(true);
    expect(r.queue).toHaveLength(1);
    expect(removeKey(r.queue, "nope").removed).toBe(false);
  });
});

describe("flushQueue", () => {
  const q3 = () => [1, 2, 3].reduce<QueuedSet[]>((q, n) => enqueue(q, input(n), n), []);

  it("sends in order and empties the queue when all succeed", async () => {
    const send = vi.fn(async (i: SaveSetInput) => ({ ok: true as const, id: `id-${i.setNumber}` }));
    const r = await flushQueue(q3(), send);
    expect(send.mock.calls.map((c) => c[0].setNumber)).toEqual([1, 2, 3]);
    expect(r.remaining).toEqual([]);
    expect(r.saved).toEqual([
      { key: "w1|barbell-bench-press|1", id: "id-1" },
      { key: "w1|barbell-bench-press|2", id: "id-2" },
      { key: "w1|barbell-bench-press|3", id: "id-3" },
    ]);
  });

  it("stops at the first network failure and keeps that set and the rest, in order", async () => {
    const send = vi.fn(async (i: SaveSetInput) => {
      if (i.setNumber === 2) throw new TypeError("Failed to fetch");
      return { ok: true as const, id: "x" };
    });
    const r = await flushQueue(q3(), send);
    expect(send).toHaveBeenCalledTimes(2);
    expect(r.remaining.map((x) => x.input.setNumber)).toEqual([2, 3]);
    expect(r.remaining[0].attempts).toBe(0); // a dropped connection doesn't count against the set
    expect(r.offline).toBe(true);
  });

  it("a set the server refuses is retried, then given up after MAX_ATTEMPTS and reported", async () => {
    const send = vi.fn(async () => ({ ok: false as const, error: "Couldn't save the set." }));
    let q = enqueue([], input(1), 1);
    for (let i = 1; i < MAX_ATTEMPTS; i++) {
      const r = await flushQueue(q, send);
      expect(r.remaining).toHaveLength(1);
      expect(r.remaining[0].attempts).toBe(i);
      expect(r.failed).toEqual([]);
      q = r.remaining;
    }
    const last = await flushQueue(q, send);
    expect(last.remaining).toEqual([]);
    expect(last.failed).toEqual([{ key: "w1|barbell-bench-press|1", setNumber: 1, exerciseSlug: "barbell-bench-press", error: "Couldn't save the set." }]);
  });

  it("an empty queue sends nothing", async () => {
    const send = vi.fn();
    expect((await flushQueue([], send)).remaining).toEqual([]);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("uploadBeforeLeaving", () => {
  const item = (n: number): QueuedSet => enqueue([], { ...input(n) }, n)[0];
  it("returns nothing when every set uploads", async () => {
    const send = vi.fn(async () => ({ ok: true as const, id: "x" }));
    expect(await uploadBeforeLeaving([item(1), item(2)], send)).toEqual([]);
    expect(send).toHaveBeenCalledTimes(2);
  });
  it("keeps sets the server rejected", async () => {
    const send = vi.fn(async (i: SaveSetInput) => (i.setNumber === 1 ? { ok: false as const, error: "no" } : { ok: true as const }));
    const left = await uploadBeforeLeaving([item(1), item(2)], send);
    expect(left.map((q) => q.input.setNumber)).toEqual([1]);
  });
  it("stops at the first network error and keeps the rest", async () => {
    const send = vi.fn(async (i: SaveSetInput) => {
      if (i.setNumber === 2) throw new Error("offline");
      return { ok: true as const };
    });
    const left = await uploadBeforeLeaving([item(1), item(2), item(3)], send);
    expect(left.map((q) => q.input.setNumber)).toEqual([2, 3]);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
