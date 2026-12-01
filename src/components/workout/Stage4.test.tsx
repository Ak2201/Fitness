// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { DEFAULT_UNITS } from "@/lib/units";
import { exerciseRecords, toPastSessions, type DetailSession } from "@/lib/workouts/exerciseDetail";
import { exercisePoints } from "@/lib/workouts/exerciseStats";
import { DragList, type DragItem } from "./DragList";
import { ExerciseTabs } from "./ExerciseTabs";
import { MuscleSplit } from "./stats/MuscleSplit";
import { WeeklyMuscleChart } from "./stats/WeeklyMuscleChart";
import { WeeklyTotalsChart } from "./stats/WeeklyTotalsChart";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

beforeAll(() => {
  // jsdom has no PointerEvent: a MouseEvent with a pointerId is enough for the drag handlers.
  if (!("PointerEvent" in window)) {
    class PE extends MouseEvent {
      pointerId: number;
      constructor(type: string, init: MouseEventInit & { pointerId?: number } = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 1;
      }
    }
    Object.assign(window, { PointerEvent: PE });
  }
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(cleanup);

describe("DragList", () => {
  const items: DragItem[] = [
    { key: "a", label: "Squat" },
    { key: "b", label: "Bench" },
    { key: "c", label: "Row" },
  ];

  it("dragging the grip past the next rows moves the item there", () => {
    const onChange = vi.fn();
    render(<DragList items={items} onChange={onChange} />);
    const rows = screen.getAllByRole("listitem");
    rows.forEach((r, i) => (r.getBoundingClientRect = () => ({ top: i * 50, height: 50, bottom: i * 50 + 50, left: 0, right: 0, width: 0, x: 0, y: i * 50, toJSON: () => ({}) })));
    const grip = screen.getByRole("button", { name: /Drag to reorder Squat/ });
    fireEvent.pointerDown(grip, { pointerId: 1, clientY: 25, button: 0 });
    fireEvent.pointerMove(grip, { pointerId: 1, clientY: 135 });
    fireEvent.pointerUp(grip, { pointerId: 1, clientY: 135 });
    expect(onChange).toHaveBeenCalledWith([items[1], items[2], items[0]]);
  });

  it("arrow keys on the grip and the arrow buttons move without dragging", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DragList items={items} onChange={onChange} />);
    screen.getByRole("button", { name: /Drag to reorder Row/ }).focus();
    await user.keyboard("{ArrowUp}");
    expect(onChange).toHaveBeenLastCalledWith([items[0], items[2], items[1]]);
    await user.click(screen.getByRole("button", { name: "Move Squat down" }));
    expect(onChange).toHaveBeenLastCalledWith([items[1], items[0], items[2]]);
    expect((screen.getByRole("button", { name: "Move Squat up" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("ExerciseTabs", () => {
  const sessions: DetailSession[] = [
    {
      workoutId: "w2",
      workoutName: "Push day",
      date: "2026-11-20",
      startedAt: "2026-11-20T09:00:00Z",
      sets: [
        { setNumber: 1, setType: "warmup", weightKg: 20, reps: 10, durationSeconds: null, distanceM: null },
        { setNumber: 2, setType: "normal", weightKg: 100, reps: 5, durationSeconds: null, distanceM: null },
      ],
    },
    {
      workoutId: "w1",
      workoutName: "Upper",
      date: "2026-11-10",
      startedAt: "2026-11-10T09:00:00Z",
      sets: [{ setNumber: 1, setType: "normal", weightKg: 90, reps: 8, durationSeconds: null, distanceM: null }],
    },
  ];
  const props = {
    name: "Bench",
    type: "weight_reps" as const,
    units: DEFAULT_UNITS,
    points: exercisePoints(toPastSessions(sessions, "weight_reps"), "weight_reps"),
    sessions,
    records: exerciseRecords(sessions, "weight_reps"),
    instructions: ["Lie on the bench with your eyes under the bar.", "Lower to the chest and press up."],
  };

  it("summary shows record tiles and the chart's metrics (heaviest, 1RM, best set, volume, reps)", () => {
    render(<ExerciseTabs {...props} />);
    expect(screen.getByRole("tab", { name: "Summary" }).getAttribute("aria-selected")).toBe("true");
    const metrics = screen.getByRole("group", { name: "Chart metric" });
    expect(within(metrics).getAllByRole("button").map((b) => b.textContent)).toEqual(["Heaviest", "Est. 1RM", "Best set", "Volume", "Total reps"]);
    expect(screen.getByText("Heaviest weight")).toBeTruthy();
  });

  it("history lists each session's sets with warm-ups marked; records list rep records", async () => {
    const user = userEvent.setup();
    render(<ExerciseTabs {...props} />);
    await user.click(screen.getByRole("tab", { name: "History" }));
    const panel = screen.getByRole("tabpanel");
    expect(within(panel).getByText("Push day")).toBeTruthy();
    expect(within(panel).getByText("W")).toBeTruthy();
    expect(within(panel).getByText("20 kg × 10")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: "Records" }));
    expect(screen.getByText("Best workout volume")).toBeTruthy();
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(9); // header + 1..8 reps
    await user.click(screen.getByRole("tab", { name: "How-to" }));
    expect(screen.getByText(/Lower to the chest/)).toBeTruthy();
  });
});

describe("statistics charts", () => {
  it("muscle split shows sets and share", () => {
    render(
      <MuscleSplit
        muscles={[
          { muscle: "chest", sets: 6, share: 0.6 },
          { muscle: "triceps", sets: 4, share: 0.4 },
        ]}
      />,
    );
    expect(screen.getByText("Chest")).toBeTruthy();
    expect(screen.getByText(/60%/)).toBeTruthy();
  });

  it("weekly muscle chart: legend for 2+ muscles, up to three chosen, and a table view", async () => {
    const user = userEvent.setup();
    const weeks = [
      { week: "2026-11-16", sets: { chest: 6, back: 4 } },
      { week: "2026-11-23", sets: { chest: 8, quads: 3 } },
    ];
    render(<WeeklyMuscleChart weeks={weeks} muscles={["chest", "back", "quads", "biceps"]} />);
    expect(screen.getByLabelText("Legend").textContent).toMatch(/Chest.*Back.*Quads/);
    expect((screen.getByRole("button", { name: "Biceps" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByLabelText("Legend").textContent).not.toMatch(/Back/);
    expect(screen.getByText("Show as table")).toBeTruthy();
  });

  it("weekly totals chart has a metric toggle and a table", () => {
    render(<WeeklyTotalsChart weeks={[{ week: "2026-11-23", workouts: 2, durationSeconds: 5400, volumeKg: 3000, sets: 30 }]} unit="kg" />);
    expect(screen.getByRole("button", { name: "Duration" })).toBeTruthy();
    expect(screen.getByText("1 h 30 min")).toBeTruthy();
    expect(screen.getByText("3,000 kg")).toBeTruthy();
  });
});
