// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { dailyScore } from "@/lib/progress/dailyScore";
import type { Achievement } from "@/lib/progress/achievements";
import { AchievementList, progressText } from "./AchievementList";
import { DailyScoreCard } from "./DailyScoreCard";

afterEach(cleanup);

describe("DailyScoreCard", () => {
  it("shows the score in an accessible ring and each part with its points", () => {
    const score = dailyScore({
      calories: { eaten: 2000, target: 2000 },
      protein: { eatenG: 75, targetG: 150 },
      training: { gymDay: false, workoutsDone: 0 },
      water: null,
      steps: null,
    });
    render(<DailyScoreCard score={score} />);
    expect(screen.getByRole("img", { name: `Today's score: ${score.score} out of 100` })).toBeTruthy();
    const list = screen.getByRole("list", { name: "How your score adds up" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(within(items[0]).getByText("Calories in range")).toBeTruthy();
    expect(within(items[0]).getByText(`${score.parts[0].points}/${score.parts[0].maxPoints}`)).toBeTruthy();
    expect(within(items[2]).getByText("Rest day")).toBeTruthy();
    expect(screen.getByText(/This is not medical advice\./)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Badges/ }).getAttribute("href")).toBe("/progress/achievements");
  });

  it("shows a friendly empty state instead of 0 when there's no data", () => {
    render(<DailyScoreCard score={dailyScore({ calories: null, protein: null, training: null, water: null, steps: null })} />);
    expect(screen.getByRole("img", { name: "No score yet today" })).toBeTruthy();
    expect(screen.getByText(/to see your score/)).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
  });
});

describe("AchievementList", () => {
  const items: Achievement[] = [
    { id: "first-workout", title: "First workout", description: "Finish your first workout.", icon: "dumbbell", earnedOn: "2026-11-01", progress: null },
    { id: "volume-100k", title: "Heavy lifter", description: "Lift this much in total.", icon: "weight", earnedOn: null, progress: { current: 45_359.237, target: 100_000, unit: "kg" } },
    { id: "food-7", title: "Week of logging", description: "Log food 7 days in a row.", icon: "utensils", earnedOn: null, progress: { current: 3, target: 7, unit: "days" } },
  ];

  it("lists earned badges with dates and locked ones with progress bars in the user's unit", () => {
    render(<AchievementList items={items} unit="lb" />);
    expect(screen.getByText("Earned 1 Nov 2026")).toBeTruthy();
    const bars = screen.getAllByRole("progressbar");
    expect(bars).toHaveLength(2);
    expect(bars[0].getAttribute("aria-valuenow")).toBe("45");
    expect(bars[1].getAttribute("aria-valuenow")).toBe("43");
    expect(screen.getByText("220,462 lb lifted")).toBeTruthy();
    expect(screen.getByText("100,000 lb of 220,462 lb")).toBeTruthy();
    expect(screen.queryByText(/\bkg\b/)).toBeNull();
  });

  it("formats body-weight progress in the chosen unit", () => {
    expect(progressText({ current: 1.5, target: 3, unit: "bodyKg" }, "kg")).toBe("1.5 of 3 kg");
    expect(progressText({ current: 2, target: 4, unit: "weeks" }, "kg")).toBe("2 of 4 weeks");
  });

  it("encourages when nothing is earned yet", () => {
    render(<AchievementList items={items.slice(1)} unit="kg" />);
    expect(screen.getByText(/No badges yet/)).toBeTruthy();
  });
});
