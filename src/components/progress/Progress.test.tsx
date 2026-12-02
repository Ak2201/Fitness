// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const saveWeighIn = vi.fn();
vi.mock("@/app/(app)/progress/actions", () => ({ saveWeighIn: (...a: unknown[]) => saveWeighIn(...a), deleteWeighIn: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

beforeAll(() => {
  // Recharts' ResponsiveContainer needs ResizeObserver (not in jsdom).
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(cleanup);

const { WeightChart } = await import("./WeightChart");
const { StrengthChart } = await import("./StrengthChart");
const { WeighInForm, WeighInList } = await import("./WeighInForm");

const entries = Array.from({ length: 40 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 9, 22 + i));
  return { date: d.toISOString().slice(0, 10), weightKg: Math.round((81 - i * 0.05) * 10) / 10 };
});

describe("WeightChart", () => {
  it("always shows a legend, a range switch and a table view", async () => {
    render(<WeightChart entries={entries} today="2026-11-30" targetKg={72} />);
    expect(screen.getByLabelText("Legend").textContent).toMatch(/Weigh-ins.*7-day average.*Trend/);
    expect(screen.getByRole("img").getAttribute("aria-label")).toMatch(/weigh-ins, latest/);

    // 90 days shows all 40; 30 days fewer
    fireEvent.click(screen.getByText("Show as table"));
    expect(screen.getAllByRole("row")).toHaveLength(41);
    fireEvent.click(screen.getByRole("button", { name: "30 days" }));
    await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(31));
  });

  it("empty state", () => {
    render(<WeightChart entries={[]} today="2026-11-30" targetKg={null} />);
    expect(screen.getByText("No weigh-ins in this range yet.")).toBeTruthy();
  });
});

describe("StrengthChart", () => {
  it("summarises the chosen exercise", () => {
    render(
      <StrengthChart
        series={[
          { slug: "barbell-bench-press", name: "Barbell Bench Press", points: [{ date: "2026-11-02", e1rm: 100 }, { date: "2026-11-30", e1rm: 107.5 }] },
          { slug: "barbell-back-squat", name: "Barbell Back Squat", points: [{ date: "2026-11-03", e1rm: 140 }] },
        ]}
      />,
    );
    const summary = () => screen.getByText(/^Best/).textContent;
    expect(summary()).toMatch(/Best 107.5 kg · \+7.5 kg since 2 Nov/);
    fireEvent.change(screen.getByLabelText("Exercise"), { target: { value: "barbell-back-squat" } });
    expect(summary()).toBe("Best 140 kg");
  });

  it("explains how to get data", () => {
    render(<StrengthChart series={[]} />);
    expect(screen.getByText(/Finish a workout/)).toBeTruthy();
  });
});

describe("WeighInForm", () => {
  it("saves a weigh-in", async () => {
    saveWeighIn.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<WeighInForm today="2026-11-30" />);
    await user.type(screen.getByLabelText("Weight (kg)"), "78.6");
    await user.click(screen.getByRole("button", { name: "Save weigh-in" }));
    await waitFor(() => expect(screen.getByText("Saved.")).toBeTruthy());
    expect(saveWeighIn).toHaveBeenCalledWith({ date: "2026-11-30", weight: 78.6, unit: "kg", bodyFatPct: null });
  });

  it("takes pounds when the unit is lb (the server converts) and lists weigh-ins in lb", async () => {
    saveWeighIn.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(
      <>
        <WeighInForm today="2026-11-30" unit="lb" />
        <WeighInList entries={[{ id: "a", date: "2026-11-29", weightKg: 80, bodyFatPct: null }]} unit="lb" />
      </>,
    );
    await user.type(screen.getByLabelText("Weight (lb)"), "176.4");
    await user.click(screen.getByRole("button", { name: "Save weigh-in" }));
    await waitFor(() => expect(saveWeighIn).toHaveBeenCalledWith({ date: "2026-11-30", weight: 176.4, unit: "lb", bodyFatPct: null }));
    expect(screen.getByText("176.4 lb")).toBeTruthy();
  });

  it("shows a validation error", async () => {
    saveWeighIn.mockResolvedValue({ ok: false, error: "Please check the highlighted fields.", fieldErrors: { weightKg: "Enter your weight" } });
    render(<WeighInForm today="2026-11-30" />);
    fireEvent.click(screen.getByRole("button", { name: "Save weigh-in" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Enter your weight"));
  });
});
