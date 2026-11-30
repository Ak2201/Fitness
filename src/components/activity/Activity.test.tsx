// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ImportSummary } from "@/lib/activity/aggregate";

const addActivity = vi.fn();
const importHealthBatch = vi.fn();
vi.mock("@/app/(app)/activity/actions", () => ({
  addActivity: (...a: unknown[]) => addActivity(...a),
  deleteActivity: vi.fn(),
  importHealthBatch: (...a: unknown[]) => importHealthBatch(...a),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

const { AddActivityForm } = await import("./AddActivityForm");
const { HealthImport } = await import("./HealthImport");
const { BalanceChart } = await import("../progress/BalanceChart");

beforeEach(() => {
  addActivity.mockReset().mockResolvedValue({ ok: true });
  importHealthBatch.mockReset();
});
afterEach(cleanup);

describe("AddActivityForm", () => {
  it("shows a live, labelled estimate that follows intensity and minutes", async () => {
    const user = userEvent.setup();
    render(<AddActivityForm today="2026-12-01" weightKg={80} imported={[]} />);
    expect(screen.getByText("≈ 480")).toBeTruthy(); // competitive badminton, 60 min, 80 kg
    expect(screen.getByText("kcal (estimate)")).toBeTruthy();
    await user.click(screen.getByRole("radio", { name: /Vigorous/ }));
    expect(screen.getByText("≈ 640")).toBeTruthy(); // (9 − 1) × 80 × 1
    await user.clear(screen.getByLabelText("Minutes"));
    await user.type(screen.getByLabelText("Minutes"), "30");
    expect(screen.getByText("≈ 320")).toBeTruthy();
  });

  it("warns when an imported workout of the same type exists that day", async () => {
    render(<AddActivityForm today="2026-12-01" weightKg={80} imported={[{ date: "2026-12-01", type: "badminton" }]} />);
    expect(screen.getByText(/counted twice/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Activity"), { target: { value: "walking" } });
    expect(screen.queryByText(/counted twice/)).toBeNull();
  });

  it("submits device calories when given", async () => {
    const user = userEvent.setup();
    render(<AddActivityForm today="2026-12-01" weightKg={80} imported={[]} />);
    await user.click(screen.getByRole("button", { name: "I have the calories from a device" }));
    await user.type(screen.getByLabelText("Calories from your watch or machine"), "455");
    await user.click(screen.getByRole("button", { name: "Add activity" }));
    await waitFor(() => expect(screen.getByText("Saved.")).toBeTruthy());
    expect(addActivity).toHaveBeenCalledWith({ date: "2026-12-01", type: "badminton", intensity: "moderate", durationMin: 60, caloriesOverride: 455 });
  });

  it("asks for a weigh-in when there's no weight to estimate from", () => {
    render(<AddActivityForm today="2026-12-01" weightKg={null} imported={[]} />);
    expect(screen.getByText(/Log your weight on Progress/)).toBeTruthy();
  });
});

describe("HealthImport", () => {
  const summary: ImportSummary = {
    dailyEnergy: Array.from({ length: 700 }, (_, i) => ({ date: `2026-0${(i % 9) + 1}-01`, activeKcal: 400 })),
    workouts: [{ externalId: "ah-0123456789abcdef", performedOn: "2026-11-30", startedAt: "2026-11-30T12:30:00.000Z", type: "badminton", name: "Badminton", durationMin: 62, calories: 455 }],
    weighIns: [{ date: "2026-11-30", weightKg: 80.9 }],
    range: { from: "2025-01-02", to: "2026-11-30" },
  };

  function fakeWorker() {
    const w = { onmessage: null as ((e: MessageEvent) => void) | null, postMessage: vi.fn(), terminate: vi.fn() };
    const emit = (data: unknown) => act(() => w.onmessage!({ data } as MessageEvent));
    return { w, emit };
  }

  it("reads on-device with progress, previews, then imports in batches", async () => {
    const { w, emit } = fakeWorker();
    importHealthBatch.mockResolvedValueOnce({ ok: true, workoutsAdded: 1, daysOfEnergy: 500, weighInsAdded: 1 }).mockResolvedValueOnce({ ok: true, workoutsAdded: 0, daysOfEnergy: 200, weighInsAdded: 0 });
    render(<HealthImport createWorker={() => w as never} />);
    expect(screen.getByText(/read on this device/)).toBeTruthy();

    const file = new File(["zip"], "export.zip", { type: "application/zip" });
    fireEvent.change(screen.getByLabelText("Apple Health export file"), { target: { files: [file] } });
    const msg = w.postMessage.mock.calls[0][0];
    expect(msg.file).toBe(file);
    expect(msg.minDate < msg.maxDate).toBe(true);

    emit({ kind: "progress", fraction: 0.42 });
    expect(screen.getByText("Reading your export… 42%")).toBeTruthy();

    emit({ kind: "done", summary });
    expect(screen.getByText("Workouts").previousSibling?.textContent).toBe("1");
    expect(screen.getByText("Days of active energy").previousSibling?.textContent).toBe("700");
    expect(w.terminate).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    await waitFor(() => expect(screen.getByText("Import complete")).toBeTruthy());
    expect(importHealthBatch).toHaveBeenCalledTimes(2); // 700 days → batches of 500
    expect(importHealthBatch.mock.calls[0][0].dailyEnergy).toHaveLength(500);
    expect(screen.getByText("1 new workouts, 700 days of active energy, 1 new weigh-ins.")).toBeTruthy();
  });

  it("shows the worker's error and lets you pick another file", () => {
    const { w, emit } = fakeWorker();
    render(<HealthImport createWorker={() => w as never} />);
    fireEvent.change(screen.getByLabelText("Apple Health export file"), { target: { files: [new File(["x"], "photo.zip")] } });
    emit({ kind: "error", message: "Couldn't find the health data (export.xml) in that file." });
    expect(screen.getByRole("alert").textContent).toMatch(/Couldn't find the health data/);
    expect(screen.getByLabelText("Apple Health export file")).toBeTruthy();
  });
});

describe("BalanceChart", () => {
  const day = (date: string, balance: number | null) => ({
    date,
    intake: balance === null ? null : 2000,
    bmr: 1780,
    activity: 900,
    burned: 2680,
    balance,
    basis: "estimate" as const,
  });

  it("has a legend with the plan line and a table view that shows blanks for unlogged days", () => {
    render(<BalanceChart days={[day("2026-11-29", -680), day("2026-11-30", null), day("2026-12-01", 120)]} planned={-550} />);
    expect(screen.getByLabelText("Legend").textContent).toMatch(/Deficit.*Surplus.*Plan \(−550 kcal\)/);
    fireEvent.click(screen.getByText("Show as table"));
    const rows = screen.getAllByRole("row").map((r) => r.textContent);
    expect(rows[1]).toMatch(/1 Dec.*2,000.*2,680 est\..*\+120/);
    expect(rows[2]).toMatch(/30 Nov–2,680 est\.–/);
  });

  it("empty state when no food is logged", () => {
    render(<BalanceChart days={[day("2026-12-01", null)]} planned={-550} />);
    expect(screen.getByText("Log food to see your daily balance.")).toBeTruthy();
  });
});
