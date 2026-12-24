// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultsForPlace } from "@/lib/training/equipment";

vi.mock("@/app/(app)/more/workout-settings/actions", () => ({ rebuildPlanForEquipment: vi.fn() }));
const { EquipmentPlanNote } = await import("./EquipmentPlanNote");

afterEach(cleanup);

describe("EquipmentPlanNote (Phase 19)", () => {
  it("names plan exercises you can't do and offers a rebuild", () => {
    render(<EquipmentPlanNote slugs={["push-up", "leg-press", "pull-up", "leg-press"]} items={[]} />);
    expect(screen.getByTestId("equipment-plan-note").textContent).toContain("2 exercises in your plan need equipment you don't have: Leg Press, Pull-Up");
    expect(screen.getByRole("button", { name: /Rebuild my plan/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Where you train" }).getAttribute("href")).toBe("/more/workout-settings");
  });

  it("renders nothing with everything (the default) or when all fit", () => {
    const { container } = render(<EquipmentPlanNote slugs={["leg-press", "pull-up"]} items={defaultsForPlace("big_gym")} />);
    expect(container.innerHTML).toBe("");
    render(<EquipmentPlanNote slugs={["push-up"]} items={[]} />);
    expect(screen.queryByTestId("equipment-plan-note")).toBeNull();
  });
});
