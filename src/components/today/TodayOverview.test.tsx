// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildProgram } from "@/lib/training/buildProgram";
import { toWeekDays } from "@/lib/training/week";
import { TodayOverview } from "./TodayOverview";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const program = buildProgram({ trainingDays: 3, minutesPerSession: 60, experience: "beginner", goal: "lose", cardioTypes: ["walking"] });
const week = toWeekDays(
  program.sessions.map((s, i) => ({
    id: `session-${i}`,
    day_of_week: s.dayOfWeek,
    name: s.name,
    kind: s.kind,
    exerciseCount: s.exercises.length,
    minutes: s.estimatedMinutes,
  })),
  program.cardio,
);
const props = {
  base: { calories: 2209, proteinG: 144, fatG: 61, carbG: 271 },
  dayTypes: { training: { calories: 2397, carbG: 318 }, rest: { calories: 1957, carbG: 208 } },
  week,
  eaten: { kcal: 0, protein: 0, carbs: 0, fat: 0 },
};

function renderOn(date: Date) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(date);
  render(<TodayOverview {...props} />);
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("TodayOverview", () => {
  it("uses training-day targets and links today's session on a lifting day", () => {
    renderOn(new Date(2026, 10, 30, 9)); // Monday 30 Nov 2026
    expect(screen.getByText("Training day targets")).toBeTruthy();
    expect(screen.getByText(/0 \/ 2,397 kcal eaten/)).toBeTruthy();
    expect(screen.getByText("0 / 318 g")).toBeTruthy();
    const link = screen.getByRole("link", { name: /Full Body A/ });
    expect(link.getAttribute("href")).toBe("/workout/session/session-0");
  });

  it("uses rest-day targets and shows cardio on a rest day", () => {
    renderOn(new Date(2026, 11, 1, 9)); // Tuesday 1 Dec 2026
    expect(screen.getByText("Rest day targets")).toBeTruthy();
    expect(screen.getByText(/0 \/ 1,957 kcal eaten/)).toBeTruthy();
    expect(screen.getByText("Rest day")).toBeTruthy();
    expect(screen.getByText("Walking")).toBeTruthy();
  });

  it("falls back to the plain target when the plan has no day types", () => {
    renderOn(new Date(2026, 10, 30, 9));
    cleanup();
    render(<TodayOverview {...props} dayTypes={null} />);
    expect(screen.getByText(/0 \/ 2,209 kcal eaten/)).toBeTruthy();
    expect(screen.queryByText(/day targets/)).toBeNull();
  });
});
