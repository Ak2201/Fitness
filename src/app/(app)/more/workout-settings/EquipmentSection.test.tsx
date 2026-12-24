// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultsForPlace, EQUIPMENT_ITEMS } from "@/lib/training/equipment";
import { DEFAULT_WORKOUT_SETTINGS, type WorkoutSettings } from "@/lib/workouts/settings";

const saveWorkoutSettings = vi.fn();
const rebuildPlanForEquipment = vi.fn();
vi.mock("./actions", () => ({
  saveWorkoutSettings: (...a: unknown[]) => saveWorkoutSettings(...a),
  rebuildPlanForEquipment: (...a: unknown[]) => rebuildPlanForEquipment(...a),
}));

import { WorkoutSettingsForm } from "./WorkoutSettingsForm";

const initial = (): WorkoutSettings => structuredClone(DEFAULT_WORKOUT_SETTINGS);
const sent = () => saveWorkoutSettings.mock.calls[0][0] as WorkoutSettings;
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save workout settings" }));

beforeEach(() => {
  saveWorkoutSettings.mockReset().mockResolvedValue({ ok: true });
  rebuildPlanForEquipment.mockReset();
});
afterEach(cleanup);

describe("Where you train (Phase 19)", () => {
  it("starts as a big gym with everything ticked", () => {
    render(<WorkoutSettingsForm initial={initial()} unit="kg" />);
    expect((screen.getByRole("radio", { name: "Big gym" }) as HTMLInputElement).checked).toBe(true);
    for (const label of ["Barbell and rack", "Bench", "Pull-up / dip bar", "Resistance bands"]) expect((screen.getByRole("checkbox", { name: label }) as HTMLInputElement).checked).toBe(true);
  });

  it("a place ticks its defaults, then items can be changed; all of it is sent", async () => {
    render(<WorkoutSettingsForm initial={initial()} unit="kg" />);
    fireEvent.click(screen.getByRole("radio", { name: "Home gym" }));
    expect((screen.getByRole("checkbox", { name: "Machines" }) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole("checkbox", { name: "Bench" })); // untick
    fireEvent.click(screen.getByRole("checkbox", { name: "Cables" })); // tick
    save();
    await screen.findByRole("status");
    expect(sent().equipment).toEqual({ place: "home_gym", items: ["barbell", "dumbbell", "cable", "kettlebell", "pull_up_bar", "bands"] });
  });

  it("bodyweight only unticks everything", () => {
    render(<WorkoutSettingsForm initial={initial()} unit="kg" />);
    fireEvent.click(screen.getByRole("radio", { name: "Bodyweight only" }));
    for (const item of EQUIPMENT_ITEMS) expect(defaultsForPlace("bodyweight")).not.toContain(item);
    expect(screen.getAllByRole("checkbox").filter((c) => (c as HTMLInputElement).checked)).toHaveLength(0);
  });

  it("asks before rebuilding the plan, and rebuilds only when you say so", async () => {
    saveWorkoutSettings.mockResolvedValue({ ok: true, offerRebuild: true });
    rebuildPlanForEquipment.mockResolvedValue({ ok: true, planId: "11111111-1111-4111-8111-111111111111" });
    render(<WorkoutSettingsForm initial={initial()} unit="kg" />);
    fireEvent.click(screen.getByRole("radio", { name: "Small gym" }));
    save();
    expect(await screen.findByRole("heading", { name: "Rebuild my plan?" })).toBeTruthy();
    expect(rebuildPlanForEquipment).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Rebuild my plan/ }));
    await waitFor(() => expect(rebuildPlanForEquipment).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Your plan was rebuilt/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "See your plan" }).getAttribute("href")).toBe("/plan/11111111-1111-4111-8111-111111111111");
    // The question goes once it's answered.
    expect(screen.queryByRole("heading", { name: "Rebuild my plan?" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Not now" })).toBeNull();
  });

  it("says so when a rebuild wouldn't change anything", async () => {
    saveWorkoutSettings.mockResolvedValue({ ok: true, offerRebuild: true });
    rebuildPlanForEquipment.mockResolvedValue({ ok: true, planId: "p", unchanged: true });
    render(<WorkoutSettingsForm initial={initial()} unit="kg" />);
    save();
    fireEvent.click(await screen.findByRole("button", { name: /Rebuild my plan/ }));
    expect(await screen.findByText(/already uses the best options/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "See your plan" })).toBeNull();
  });

  it("Not now closes the offer; no offer when the server doesn't make one", async () => {
    saveWorkoutSettings.mockResolvedValueOnce({ ok: true, offerRebuild: true }).mockResolvedValueOnce({ ok: true });
    render(<WorkoutSettingsForm initial={initial()} unit="kg" />);
    save();
    await screen.findByRole("heading", { name: "Rebuild my plan?" });
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(screen.queryByRole("heading", { name: "Rebuild my plan?" })).toBeNull();
    save();
    await waitFor(() => expect(saveWorkoutSettings).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("heading", { name: "Rebuild my plan?" })).toBeNull();
  });

  it("shows a rebuild error and keeps the offer", async () => {
    saveWorkoutSettings.mockResolvedValue({ ok: true, offerRebuild: true });
    rebuildPlanForEquipment.mockResolvedValue({ ok: false, error: "Couldn't rebuild your plan. Please try again." });
    render(<WorkoutSettingsForm initial={initial()} unit="kg" />);
    save();
    fireEvent.click(await screen.findByRole("button", { name: /Rebuild my plan/ }));
    expect(await screen.findByText("Couldn't rebuild your plan. Please try again.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Rebuild my plan?" })).toBeTruthy();
  });
});
