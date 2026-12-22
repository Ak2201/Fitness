// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { exerciseRecords, type DetailSession } from "@/lib/workouts/exerciseDetail";
import { yearCalendar, type MuscleShare, type TopExercise } from "@/lib/workouts/stats";
import { ExerciseTabs } from "../ExerciseTabs";
import { CalendarViewToggle } from "../WorkoutCalendar";
import { HistoryYearCard } from "./HistoryYearCard";
import { MostTrained } from "./MostTrained";
import { MuscleBodyMap } from "./MuscleBodyMap";
import { YearHeatmap } from "./YearHeatmap";
import { YearMonthsChart } from "./YearMonthsChart";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

afterEach(cleanup);

describe("MuscleBodyMap", () => {
  it("shades muscles by share of sets, leaves untrained ones neutral, and has a key", () => {
    const muscles: MuscleShare[] = [
      { muscle: "chest", sets: 8, share: 0.5 },
      { muscle: "triceps", sets: 4, share: 0.25 },
      { muscle: "quads", sets: 1, share: 0.0625 },
    ];
    const { container } = render(<MuscleBodyMap muscles={muscles} />);
    expect(container.querySelector('[data-muscle="chest"]')?.getAttribute("data-level")).toBe("4");
    expect(container.querySelector('[data-muscle="triceps"]')?.getAttribute("data-level")).toBe("2");
    expect(container.querySelector('[data-muscle="quads"]')?.getAttribute("data-level")).toBe("1");
    expect(container.querySelector('[data-muscle="back"]')).toBeNull();
    expect(container.querySelector('[data-muscle="chest"] title')?.textContent).toBe("Chest: 8 sets, 50% of sets");
    const key = screen.getByRole("list", { name: /Body map key/ });
    expect(within(key).getAllByRole("listitem")).toHaveLength(5);
    expect(within(key).getByText("Not trained")).toBeTruthy();
    // Never a second "Sets per muscle" list (the bars below are that list).
    expect(screen.queryByRole("list", { name: "Sets per muscle" })).toBeNull();
  });
  it("draws nothing without data", () => {
    const { container } = render(<MuscleBodyMap muscles={[]} />);
    expect(container.innerHTML).toBe("");
  });
});

describe("MostTrained", () => {
  const t = (slug: string, sets: number, volumeKg: number): TopExercise => ({ slug, name: slug.toUpperCase(), sets, workouts: 2, volumeKg });
  it("switches between ranking by sets and by volume", () => {
    render(<MostTrained bySets={[t("pushup", 9, 0), t("bench", 4, 2000)]} byVolume={[t("bench", 4, 2000)]} unit="kg" />);
    const bySets = screen.getByRole("list", { name: "Most trained exercises by sets" });
    expect(within(bySets).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/workout/exercises/pushup", "/workout/exercises/bench"]);
    expect(bySets.textContent).toContain("9 sets");
    fireEvent.click(screen.getByRole("radio", { name: "By volume" }));
    const byVolume = screen.getByRole("list", { name: "Most trained exercises by volume" });
    expect(byVolume.textContent).toContain("2,000 kg");
    expect(within(byVolume).getAllByRole("link")).toHaveLength(1);
  });
  it("shows lb when the unit is lb", () => {
    render(<MostTrained bySets={[]} byVolume={[t("bench", 4, 100)]} unit="lb" />);
    expect(screen.getByText("No working sets in this period.")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "By volume" }));
    expect(screen.getByRole("list", { name: /by volume/ }).textContent).toContain("220 lb");
  });
});

describe("YearHeatmap and HistoryYearCard", () => {
  const months = yearCalendar("2026", ["2026-03-02", "2026-03-02", "2026-03-02", "2026-12-01"], "mon");
  it("links each month (past or current) to History with its count; future months are not links", () => {
    render(<YearHeatmap months={yearCalendar("2026", ["2026-03-02"], "sun")} today="2026-06-10" first="sun" />);
    const march = screen.getByRole("link", { name: "March 2026: 1 workout" });
    expect(march.getAttribute("href")).toBe("/workout/history?month=2026-03");
    expect(screen.queryByRole("link", { name: /July 2026/ })).toBeNull();
    expect(screen.getByText("July 2026: 0 workouts")).toBeTruthy();
    expect(within(screen.getByRole("list", { name: "Heat map key" })).getByText("3 or more")).toBeTruthy();
  });
  it("shades days by count", () => {
    const { container } = render(<YearHeatmap months={months} today="2026-12-22" first="mon" />);
    expect(container.querySelector('[title^="2026-03-02"]')?.getAttribute("data-level")).toBe("3");
    expect(container.querySelector('[title^="2026-12-01"]')?.getAttribute("data-level")).toBe("1");
  });
  it("the card has year arrows, a total and a link to the year in review", () => {
    render(<HistoryYearCard year="2026" months={months} today="2026-12-22" first="mon" hasPrev />);
    expect(screen.getByRole("link", { name: "Previous year, 2025" }).getAttribute("href")).toBe("/workout/history?view=year&year=2025");
    expect(screen.queryByRole("link", { name: /Next year/ })).toBeNull();
    expect(screen.getByText("4 workouts in 2026")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Year in review" }).getAttribute("href")).toBe("/workout/stats/year?year=2026");
  });
  it("the view toggle marks the current view", () => {
    render(<CalendarViewToggle view="year" month="2026-12" year="2026" />);
    const nav = screen.getByRole("navigation", { name: "Calendar view" });
    expect(within(nav).getByRole("link", { name: "Year" }).getAttribute("aria-current")).toBe("page");
    expect(within(nav).getByRole("link", { name: "Month" }).getAttribute("href")).toBe("/workout/history?month=2026-12");
  });
});

describe("YearMonthsChart", () => {
  it("has a metric switch and a table view with every month", () => {
    const months = Array.from({ length: 12 }, (_, i) => ({ month: `2026-${String(i + 1).padStart(2, "0")}`, workouts: i, durationSeconds: 3600 * i, volumeKg: 1000 * i, sets: 10 * i }));
    render(<YearMonthsChart months={months} unit="kg" />);
    expect(within(screen.getByRole("group", { name: "Chart metric" })).getAllByRole("button")).toHaveLength(4);
    expect(screen.getByText("Show as table")).toBeTruthy();
    const rows = screen.getAllByRole("row");
    expect(rows).toHaveLength(13);
    expect(rows[12].textContent).toContain("11 workouts");
  });
});

describe("ExerciseTabs records: this year", () => {
  it("marks records set in the current year and counts them", () => {
    const sessions: DetailSession[] = [
      { workoutId: "w1", workoutName: "Old", date: "2025-11-01", startedAt: "2025-11-01T09:00:00Z", sets: [{ setNumber: 1, setType: "normal", weightKg: 100, reps: 5, durationSeconds: null, distanceM: null }] },
      { workoutId: "w2", workoutName: "New", date: "2026-02-01", startedAt: "2026-02-01T09:00:00Z", sets: [{ setNumber: 1, setType: "normal", weightKg: 80, reps: 12, durationSeconds: null, distanceM: null }] },
    ];
    render(
      <ExerciseTabs
        initialTab="records"
        name="Bench"
        type="weight_reps"
        units={{ weight: "kg", distance: "km" }}
        points={[]}
        sessions={sessions}
        records={exerciseRecords(sessions, "weight_reps")}
        year="2026"
        instructions={[]}
      />,
    );
    expect(screen.getByText(/2 records and 7 rep records set in 2026/)).toBeTruthy();
    const heaviest = screen.getByText("Heaviest weight");
    expect(heaviest.textContent).not.toContain("This year");
    expect(screen.getByText("Best set volume").textContent).toContain("This year");
    expect(within(screen.getByRole("table")).getAllByText("This year")).toHaveLength(7);
  });
});
