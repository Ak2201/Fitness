import { describe, expect, it } from "vitest";
import { isoWeekdayOf, planUpcoming, sessionsBehind, type QueueInput } from "./queue";

// 2026-11-30 is a Monday.
const sessions = [
  { id: "A", name: "Upper A" },
  { id: "B", name: "Lower A" },
  { id: "C", name: "Upper B" },
  { id: "D", name: "Lower B" },
];
const base: QueueInput = {
  sessions,
  gymDays: [1, 2, 4, 5], // Mon Tue Thu Fri
  programStart: "2026-11-30",
  today: "2026-11-30",
  completed: [],
  horizonDays: 14,
};
const lifting = (input: QueueInput) => planUpcoming(input).filter((d) => d.session);

describe("isoWeekdayOf", () => {
  it("maps dates to 1 = Mon … 7 = Sun", () => {
    expect(isoWeekdayOf("2026-11-30")).toBe(1);
    expect(isoWeekdayOf("2026-12-06")).toBe(7);
  });
});

describe("planUpcoming", () => {
  it("on track: sessions sit on the chosen days in order, nothing moved", () => {
    const up = lifting(base).slice(0, 4);
    expect(up.map((d) => [d.date, d.session?.id, d.movedFrom])).toEqual([
      ["2026-11-30", "A", null],
      ["2026-12-01", "B", null],
      ["2026-12-03", "C", null],
      ["2026-12-04", "D", null],
    ]);
    expect(up[0].isToday).toBe(true);
  });

  it("missed Monday → Upper A moves to Tuesday and everything after shifts one gym day", () => {
    const up = lifting({ ...base, today: "2026-12-01" }).slice(0, 4);
    expect(up.map((d) => [d.date, d.session?.id, d.movedFrom])).toEqual([
      ["2026-12-01", "A", "2026-11-30"],
      ["2026-12-03", "B", "2026-12-01"],
      ["2026-12-04", "C", "2026-12-03"],
      ["2026-12-07", "D", "2026-12-04"],
    ]);
  });

  it("training on a day that wasn't planned still advances the queue", () => {
    // Did Upper A on Wednesday (not a gym day). Next is Lower A on Thursday.
    const up = lifting({ ...base, today: "2026-12-02", completed: [{ sessionId: "A", performedOn: "2026-12-02" }] });
    expect(up[0]).toMatchObject({ date: "2026-12-03", session: { id: "B" } });
  });

  it("after today's workout is done, the next session starts tomorrow at the earliest", () => {
    const up = lifting({ ...base, today: "2026-11-30", completed: [{ sessionId: "A", performedOn: "2026-11-30" }] });
    expect(up[0]).toMatchObject({ date: "2026-12-01", session: { id: "B" }, movedFrom: null });
  });

  it("an open (in-progress) workout today holds its session on today", () => {
    const up = lifting({ ...base, today: "2026-12-01", open: { sessionId: "A" } });
    expect(up[0]).toMatchObject({ date: "2026-12-01", session: { id: "A" }, inProgress: true });
    expect(up[1]).toMatchObject({ date: "2026-12-03", session: { id: "B" } });
  });

  it("the rotation wraps around (A after D) and never puts two sessions on one day", () => {
    const completed = ["A", "B", "C", "D"].map((id, i) => ({ sessionId: id, performedOn: ["2026-11-30", "2026-12-01", "2026-12-03", "2026-12-04"][i] }));
    const up = planUpcoming({ ...base, today: "2026-12-05", completed });
    const withSession = up.filter((d) => d.session);
    expect(withSession[0]).toMatchObject({ date: "2026-12-07", session: { id: "A" }, movedFrom: null });
    expect(new Set(withSession.map((d) => d.date)).size).toBe(withSession.length);
  });

  it("workouts outside the program (other sessions / empty or quick workouts) don't advance the queue", () => {
    const up = lifting({ ...base, today: "2026-12-01", completed: [{ sessionId: null, performedOn: "2026-11-30" }] });
    expect(up[0]).toMatchObject({ session: { id: "A" }, movedFrom: "2026-11-30" });
  });

  it("covers horizonDays days starting today, with weekdays", () => {
    const up = planUpcoming(base);
    expect(up).toHaveLength(14);
    expect(up[0]).toMatchObject({ date: "2026-11-30", dayOfWeek: 1 });
    expect(up[13]).toMatchObject({ date: "2026-12-13", dayOfWeek: 7 });
  });

  it("no sessions or no gym days → nothing scheduled", () => {
    expect(lifting({ ...base, sessions: [] })).toEqual([]);
    expect(lifting({ ...base, gymDays: [] })).toEqual([]);
  });

  it("reports how many sessions behind the original plan you are", () => {
    expect(sessionsBehind({ ...base, today: "2026-11-30" })).toBe(0);
    expect(sessionsBehind({ ...base, today: "2026-12-03" })).toBe(2); // Mon and Tue missed
    expect(sessionsBehind({ ...base, today: "2026-12-03", completed: [{ sessionId: "A", performedOn: "2026-12-02" }] })).toBe(1);
    const r = planUpcoming({ ...base, today: "2026-12-03" }).find((d) => d.session);
    expect(r?.movedFrom).toBe("2026-11-30"); // A was due Monday, now Thursday
  });
});
