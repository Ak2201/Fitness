import { beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.fn();
let configured = true;
let quota: string | null = "usage-1";
const recordUsage = vi.fn();
const summary = {
  range: { start: "2026-11-23", end: "2026-11-29", complete: true, days: 7 },
  food: { daysLogged: 7, avgKcal: 2100, avgTarget: 2100, diffKcal: 0, avgProtein: 140, proteinTarget: 150, proteinDays: 7 },
  wins: ["Logged food 7 of 7 days."],
  watch: [],
};
const getWeekSummary = vi.fn(async () => ({ summary, goal: "lose" }));

vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: {}, userId: "user-1" }) }));
vi.mock("@/lib/time/server", () => ({ getUserToday: async () => "2026-12-02" }));
vi.mock("@/lib/ai/config", async (orig) => ({ ...(await orig<typeof import("@/lib/ai/config")>()), aiConfigured: () => configured }));
vi.mock("@/lib/ai/quota", () => ({ takeQuota: async () => quota, recordUsage: (...a: unknown[]) => recordUsage(...a) }));
vi.mock("@/lib/ai/client", () => ({ getAnthropic: () => ({ beta: { messages: { create } } }) }));
vi.mock("@/lib/progress/weekly.server", () => ({ getWeekSummary: (...a: unknown[]) => getWeekSummary(...(a as [])) }));

const { explainWeek } = await import("./actions");

beforeEach(() => {
  configured = true;
  quota = "usage-1";
  create.mockReset().mockResolvedValue({ stop_reason: "end_turn", content: [{ type: "text", text: "Great week. This is not medical advice." }], usage: { input_tokens: 300, output_tokens: 60 } });
  recordUsage.mockReset();
  getWeekSummary.mockClear();
});

describe("explainWeek", () => {
  it("recomputes the week on the server and sends only those numbers, inside <user_data>", async () => {
    const r = await explainWeek({ weekStart: "2026-11-23", avgKcal: 1 });
    expect(r).toEqual({ ok: true, text: "Great week. This is not medical advice." });
    expect(getWeekSummary).toHaveBeenCalledWith({}, "user-1", "2026-11-23", "2026-12-02");
    const req = create.mock.calls[0][0];
    expect(req.model).toBe("claude-opus-5-5");
    expect(req.system).toMatch(/only put them into friendly words/);
    expect(req.messages[0].content).toMatch(/^<user_data>\n\{"goal":"lose","range"/);
    expect(req.messages[0].content).not.toContain('"avgKcal":1,');
    expect(recordUsage).toHaveBeenCalledWith({}, "usage-1", { input_tokens: 300, output_tokens: 60 });
  });

  it("only Mondays within the last year, never the future", async () => {
    expect((await explainWeek({ weekStart: "2026-11-24" })).ok).toBe(false);
    expect((await explainWeek({ weekStart: "2026-12-07" })).ok).toBe(false);
    expect((await explainWeek({ weekStart: "2025-01-06" })).ok).toBe(false);
    expect(create).not.toHaveBeenCalled();
  });

  it("explains when AI is off, over quota, refused or failing", async () => {
    configured = false;
    expect(await explainWeek({ weekStart: "2026-11-23" })).toMatchObject({ ok: false, error: /isn't set up/ });
    configured = true;
    quota = null;
    expect(await explainWeek({ weekStart: "2026-11-23" })).toMatchObject({ ok: false, error: /a lot today/ });
    quota = "usage-2";
    create.mockResolvedValueOnce({ stop_reason: "refusal", content: [], usage: {} });
    expect((await explainWeek({ weekStart: "2026-11-23" })).ok).toBe(false);
    create.mockRejectedValueOnce(new Error("network"));
    expect(await explainWeek({ weekStart: "2026-11-23" })).toMatchObject({ ok: false, error: /didn't respond/ });
  });
});
