import { describe, expect, it } from "vitest";
import { deleteFastSchema, endFastSchema, makeEditFastSchema, makeStartFastSchema } from "./fasting";

const now = new Date("2026-12-22T12:00:00.000Z");
const H = 3_600_000;
const ago = (hours: number) => new Date(now.getTime() - hours * H).toISOString();
const ID = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";

describe("start", () => {
  const schema = makeStartFastSchema(now);

  it("accepts a preset or custom goal from 1 to 168 hours, to one decimal", () => {
    expect(schema.safeParse({ goalHours: 16 }).success).toBe(true);
    expect(schema.safeParse({ goalHours: 1 }).success).toBe(true);
    expect(schema.safeParse({ goalHours: 168 }).success).toBe(true);
    expect(schema.safeParse({ goalHours: 15.5 }).success).toBe(true);
    expect(schema.safeParse({ goalHours: 0.5 }).success).toBe(false);
    expect(schema.safeParse({ goalHours: 169 }).success).toBe(false);
    expect(schema.safeParse({ goalHours: 16.25 }).success).toBe(false);
    expect(schema.safeParse({ goalHours: "16" }).success).toBe(false);
    expect(schema.safeParse({}).success).toBe(false);
  });

  it("lets the start be up to 48 hours ago, never in the future", () => {
    expect(schema.safeParse({ goalHours: 16, startedAt: ago(3) }).success).toBe(true);
    expect(schema.safeParse({ goalHours: 16, startedAt: ago(48) }).success).toBe(true);
    expect(schema.safeParse({ goalHours: 16, startedAt: ago(48.1) }).success).toBe(false);
    expect(schema.safeParse({ goalHours: 16, startedAt: ago(-0.5) }).success).toBe(false);
    expect(schema.safeParse({ goalHours: 16, startedAt: "yesterday" }).success).toBe(false);
  });

  it("allows a minute of clock difference", () => {
    expect(schema.safeParse({ goalHours: 16, startedAt: ago(-0.5 / 60) }).success).toBe(true);
  });
});

describe("edit", () => {
  const schema = makeEditFastSchema(now);

  it("needs an id, a start before the end, and an end not in the future", () => {
    expect(schema.safeParse({ id: ID, startedAt: ago(20), endedAt: ago(4) }).success).toBe(true);
    expect(schema.safeParse({ id: ID, startedAt: ago(4), endedAt: ago(20) }).success).toBe(false);
    expect(schema.safeParse({ id: ID, startedAt: ago(4), endedAt: ago(4) }).success).toBe(false);
    expect(schema.safeParse({ id: ID, startedAt: ago(4), endedAt: ago(-2) }).success).toBe(false);
    expect(schema.safeParse({ id: "nope", startedAt: ago(20), endedAt: ago(4) }).success).toBe(false);
  });

  it("refuses fasts longer than 7 days (the most that can be stored)", () => {
    expect(schema.safeParse({ id: ID, startedAt: ago(24 * 7 + 1), endedAt: ago(1) }).success).toBe(true);
    expect(schema.safeParse({ id: ID, startedAt: ago(24 * 7 + 2), endedAt: ago(1) }).success).toBe(false);
  });

  it("puts the error on the field to fix", () => {
    const r = schema.safeParse({ id: ID, startedAt: ago(4), endedAt: ago(20) });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["endedAt"]);
  });
});

describe("end and delete", () => {
  it("need a uuid", () => {
    expect(endFastSchema.safeParse({ id: ID }).success).toBe(true);
    expect(endFastSchema.safeParse({ id: "1" }).success).toBe(false);
    expect(deleteFastSchema.safeParse({ id: ID }).success).toBe(true);
    expect(deleteFastSchema.safeParse({}).success).toBe(false);
  });
});
