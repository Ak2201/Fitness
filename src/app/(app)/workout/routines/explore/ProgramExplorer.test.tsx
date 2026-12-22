// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PROGRAMS } from "@/lib/workouts/routineLibrary";
import { ProgramExplorer } from "./ProgramExplorer";

afterEach(cleanup);

const links = () => within(screen.getByRole("list", { name: "Programs" })).getAllByRole("link");

describe("ProgramExplorer", () => {
  it("lists every program, each linking to its page", () => {
    render(<ProgramExplorer programs={PROGRAMS} />);
    expect(links()).toHaveLength(PROGRAMS.length);
    expect(screen.getByRole("link", { name: /Full body, 3 days/ }).getAttribute("href")).toBe("/workout/routines/explore/full-body-3");
    expect(screen.getByText(`${PROGRAMS.length} programs`)).toBeTruthy();
  });

  it("filters by level, equipment and days, with pressed chips", () => {
    render(<ProgramExplorer programs={PROGRAMS} />);
    const equipment = screen.getByRole("group", { name: "Equipment" });
    fireEvent.click(within(equipment).getByRole("button", { name: "Bodyweight" }));
    expect(within(equipment).getByRole("button", { name: "Bodyweight" }).getAttribute("aria-pressed")).toBe("true");
    expect(links().every((a) => /Bodyweight/.test(a.textContent ?? ""))).toBe(true);
    fireEvent.click(within(screen.getByRole("group", { name: "Days per week" })).getByRole("button", { name: "3 days" }));
    expect(links()).toHaveLength(1);
    expect(screen.getByText("1 program")).toBeTruthy();
  });

  it("offers to clear filters when nothing matches", () => {
    render(<ProgramExplorer programs={PROGRAMS} />);
    fireEvent.click(within(screen.getByRole("group", { name: "Level" })).getByRole("button", { name: "Advanced" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Equipment" })).getByRole("button", { name: "Bodyweight" }));
    expect(screen.getByText("No program matches those filters.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(links()).toHaveLength(PROGRAMS.length);
  });
});
