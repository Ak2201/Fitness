// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ShortcutGuides } from "./ShortcutGuides";

afterEach(cleanup);

describe("ShortcutGuides: FitPlan Sync saves phone workouts to Apple Health", () => {
  it("lists the new steps in order, in the numbered list, with this site's addresses", () => {
    const { container } = render(<ShortcutGuides baseUrl="https://fitplan.example" />);
    const guide = container.querySelector("#health-sync")!;
    const steps = [...guide.querySelectorAll(":scope > ol > li")].map((li) => li.textContent ?? "");
    const at = (re: RegExp) => steps.findIndex((s) => re.test(s));
    const pending = at(/\/api\/shortcuts\/health\/pending/);
    const repeat = at(/Log Workout/);
    expect(at(/\/api\/shortcuts\/health(?!\/)/)).toBeLessThan(pending);
    expect(pending).toBeGreaterThan(0);
    expect(at(/value for workouts/i)).toBe(pending + 1);
    expect(repeat).toBe(pending + 2);
    expect(steps[repeat]).toMatch(/Traditional Strength Training/);
    expect(steps[repeat]).toContain("https://fitplan.example/api/shortcuts/health/saved");
    expect(at(/Run it once by hand/)).toBeGreaterThan(repeat);
  });

  it("explains the rules that stop a workout being counted twice", () => {
    render(<ShortcutGuides baseUrl="https://fitplan.example" />);
    const guide = within(document.getElementById("health-sync")!);
    expect(guide.getByText(/within 3 minutes of a\s+gym session/)).toBeTruthy();
    expect(guide.getByText(/started on the FitPlan watch app are left out/)).toBeTruthy();
  });

  it("offers the ready-made Save to Health Shortcut as a download, with a check-before-first-run note", () => {
    const { container } = render(<ShortcutGuides baseUrl="https://fitplan.example" />);
    const link = within(container.querySelector("#health-sync") as HTMLElement).getByRole("link", { name: /Add the ready-made Shortcut/ });
    expect(link.getAttribute("href")).toBe("/shortcuts/FitPlan-Health.shortcut");
    expect(link.hasAttribute("download")).toBe(true);
    expect(link.closest("li")?.textContent).toMatch(/Save phone workouts to Health/);
    expect(link.closest("li")?.textContent).toMatch(/check the type, date and duration/);
  });

  it("keeps the existing guide titles", () => {
    render(<ShortcutGuides baseUrl="https://fitplan.example" />);
    for (const t of ["Log my weight", "Quick add food", "Sync Apple Watch & Health automatically", "Open a page straight away"]) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
  });
});
