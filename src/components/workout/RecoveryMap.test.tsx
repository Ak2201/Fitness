// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { muscleRecovery, type RecoverySet } from "@/lib/workouts/recovery";
import { RecoveryMap, recoverySummary } from "./RecoveryMap";

const NOW = "2026-12-20T12:00:00.000Z";
const at = (h: number) => new Date(Date.parse(NOW) - h * 3_600_000).toISOString();
const sets = (n: number, partial: Partial<RecoverySet>): RecoverySet[] =>
  Array.from({ length: n }, () => ({
    performedAt: at(0),
    setType: "normal",
    primaryMuscle: "chest",
    secondaryMuscles: [],
    trackingType: "weight_reps",
    reps: 8,
    durationSeconds: null,
    distanceM: null,
    ...partial,
  }));

afterEach(cleanup);

describe("RecoveryMap", () => {
  it("shows each muscle's status in words, a legend and the disclaimer", () => {
    // Quads just done (worked), chest 36 h ago (50%, recovering), everything else ready.
    const result = muscleRecovery([...sets(8, { primaryMuscle: "quads" }), ...sets(8, { primaryMuscle: "chest", performedAt: at(36) })], NOW);
    const { container } = render(<RecoveryMap result={result} />);

    expect(screen.getByRole("heading", { name: "Muscle recovery" })).toBeTruthy();
    const list = screen.getByRole("list", { name: "Recovery by muscle" });
    expect(within(list).getByText(/^Quads: worked hard, 0% recovered, last trained just now\./)).toBeTruthy();
    expect(within(list).getByText(/^Chest: recovering, 50% recovered, last trained 36 h ago\./)).toBeTruthy();
    expect(within(list).getByText(/^Abs: ready, 100% recovered, last trained not in the last 7 days\./)).toBeTruthy();

    const key = screen.getByRole("list", { name: "Colour key" });
    expect(within(key).getByText("Ready")).toBeTruthy();
    expect(within(key).getByText("Recovering")).toBeTruthy();
    expect(within(key).getByText("Worked hard")).toBeTruthy();

    expect(screen.getByText(/Recovering: Chest \(50%\) · Worked hard: Quads \(0%\)/)).toBeTruthy();
    expect(screen.getByText("How it works")).toBeTruthy();
    expect(screen.getByText("This is not medical advice.")).toBeTruthy();

    expect(container.querySelector('[data-muscle="quads"]')?.getAttribute("data-status")).toBe("worked");
    expect(container.querySelector('[data-muscle="chest"]')?.getAttribute("data-status")).toBe("recovering");
  });

  it("shows an empty state when nothing was logged in 7 days", () => {
    render(<RecoveryMap result={muscleRecovery([], NOW)} />);
    expect(screen.getByText(/No strength sets in the last 7 days/)).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Recovery by muscle" })).toBeNull();
    expect(screen.getByText("This is not medical advice.")).toBeTruthy();
  });

  it("summary says 'everything' when all muscles are ready", () => {
    const result = muscleRecovery(sets(1, { primaryMuscle: "biceps", performedAt: at(140) }), NOW);
    expect(result.hasData).toBe(true);
    expect(recoverySummary(result)).toBe("Ready: everything");
  });
});
