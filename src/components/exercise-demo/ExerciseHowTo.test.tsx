// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ExerciseHowTo } from "./ExerciseHowTo";

const exerciseImageUrl = vi.fn<(input: unknown) => Promise<{ ok: true; url: string | null }>>(async () => ({ ok: true, url: "https://x.test/mine.jpg" }));
vi.mock("@/app/(app)/workout/exercises/imageActions", () => ({ exerciseImageUrl: (i: unknown) => exerciseImageUrl(i) }));

beforeAll(() => {
  // jsdom has no <dialog> methods.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});
afterEach(() => {
  cleanup();
  exerciseImageUrl.mockClear();
});

describe("ExerciseHowTo", () => {
  it("opens a sheet with the animated demo and cues for a library exercise, without asking the server", async () => {
    render(<ExerciseHowTo slug="pull-up" name="Pull-Up" equipment="bodyweight" />);
    await userEvent.click(screen.getByRole("button", { name: "How to: Pull-Up" }));
    const dialog = screen.getByRole("dialog", { name: "How to: Pull-Up" });
    expect(within(dialog).getByRole("img", { name: /^Animated demo of Pull-Up: a figure/ })).toBeTruthy();
    expect(within(dialog).getByText("This is not medical advice.")).toBeTruthy();
    expect(exerciseImageUrl).not.toHaveBeenCalled();
  });

  it("shows your own picture for a custom exercise that has one", async () => {
    render(<ExerciseHowTo slug="custom-sled-push" name="Sled Push" equipment="machine" />);
    await userEvent.click(screen.getByRole("button", { name: "How to: Sled Push" }));
    await waitFor(() => expect(screen.getByRole("img", { name: "Your picture of Sled Push" })).toBeTruthy());
    expect(exerciseImageUrl).toHaveBeenCalledWith({ slug: "custom-sled-push" });
  });

  it("falls back to the drawn demo when a custom exercise has no picture", async () => {
    exerciseImageUrl.mockResolvedValueOnce({ ok: true, url: null });
    render(<ExerciseHowTo slug="custom-zercher-squat" name="Zercher Squat" equipment="barbell" />);
    await userEvent.click(screen.getByRole("button", { name: "How to: Zercher Squat" }));
    await waitFor(() => expect(exerciseImageUrl).toHaveBeenCalled());
    expect(screen.getByRole("img", { name: /^Animated demo of Zercher Squat: a figure sits down into a squat/ })).toBeTruthy();
  });

  it("draws a custom exercise with an unusual name from its pattern or tracking type, not the ready stance", async () => {
    exerciseImageUrl.mockResolvedValue({ ok: true, url: null });
    render(<ExerciseHowTo slug="custom-zorbik" name="Zorbik" equipment="bodyweight" pattern="vertical_pull" trackingType="bodyweight_reps" />);
    await userEvent.click(screen.getByRole("button", { name: "How to: Zorbik" }));
    await waitFor(() => expect(exerciseImageUrl).toHaveBeenCalled());
    expect(screen.getByRole("img", { name: /^Animated demo of Zorbik: a figure/ }).getAttribute("aria-label")).not.toMatch(/stands tall in a ready position/);
    cleanup();
    render(<ExerciseHowTo slug="custom-plonk" name="Plonk" equipment="bodyweight" trackingType="duration" />);
    await userEvent.click(screen.getByRole("button", { name: "How to: Plonk" }));
    await waitFor(() => expect(screen.getByRole("img", { name: /^Animated demo of Plonk: a figure/ })).toBeTruthy());
    expect(screen.getByRole("img", { name: /^Animated demo of Plonk/ }).getAttribute("aria-label")).not.toMatch(/ready position/);
    exerciseImageUrl.mockReset();
    exerciseImageUrl.mockImplementation(async () => ({ ok: true, url: "https://x.test/mine.jpg" }));
  });
});
