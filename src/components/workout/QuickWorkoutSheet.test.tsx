// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QuickPreview } from "@/lib/training/quick";
import type { QuickChoices } from "@/lib/training/quickChoices";

const previewQuickWorkout = vi.fn();
const startQuickWorkout = vi.fn();
vi.mock("@/app/(app)/workout/quickActions", () => ({
  previewQuickWorkout: (...a: unknown[]) => previewQuickWorkout(...a),
  startQuickWorkout: (...a: unknown[]) => startQuickWorkout(...a),
}));

import { QuickWorkoutForm, QuickWorkoutSheet } from "./QuickWorkoutSheet";

const preview = (over: Partial<QuickPreview> = {}): QuickPreview => ({
  title: "Quick · Full body · 45 min",
  minutes: 44,
  totalMinutes: 44,
  short: false,
  exercises: [
    { slot: 0, name: "Barbell Back Squat", detail: "3 × 6–8", recovering: false, canSwap: true },
    { slot: 1, name: "Barbell Bench Press", detail: "3 × 6–8", recovering: false, canSwap: true },
    { slot: 2, name: "Lat Pulldown", detail: "3 × 8–12", recovering: false, canSwap: true },
    { slot: 3, name: "Romanian Deadlift", detail: "3 × 8–12", recovering: false, canSwap: true },
  ],
  finisher: null,
  finisherUnavailable: false,
  skippedRecovering: [],
  recoveringIncluded: [],
  ...over,
});
const lastChoices = () => previewQuickWorkout.mock.calls.at(-1)![0] as QuickChoices;
const startButton = () => screen.getByRole("button", { name: "Start" });

beforeEach(() => {
  previewQuickWorkout.mockReset().mockResolvedValue({ ok: true, preview: preview() });
  startQuickWorkout.mockReset();
});
afterEach(cleanup);

describe("QuickWorkoutSheet", () => {
  it("opens from a Quick workout button", async () => {
    render(<QuickWorkoutSheet placeLabel="Big gym" finisherTypes={["running"]} />);
    expect(screen.queryByRole("heading", { name: "Quick workout" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Quick workout" }));
    expect(await screen.findByRole("heading", { name: "Quick workout" })).toBeTruthy();
    expect(await screen.findByText("Barbell Back Squat")).toBeTruthy();
  });
});

describe("QuickWorkoutForm", () => {
  it("asks the server for a preview of the default choices and shows it with the disclaimer", async () => {
    render(<QuickWorkoutForm placeLabel="Home gym" finisherTypes={["running", "cycling"]} />);
    expect(await screen.findByText("Romanian Deadlift")).toBeTruthy();
    expect(lastChoices()).toEqual({ focus: "full_body", muscles: [], minutes: 45, place: "mine", variant: 0, swaps: [], finisher: null });
    expect(screen.getByText("4 exercises · ~44 min")).toBeTruthy();
    expect(screen.getByText(/This is not medical advice\./)).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Home gym" }).getAttribute("aria-checked")).toBe("true");
  });

  it("sends changed choices: focus, time, bodyweight only, finisher", async () => {
    render(<QuickWorkoutForm placeLabel="Big gym" finisherTypes={["running"]} />);
    await screen.findByText("Romanian Deadlift");
    fireEvent.click(screen.getByRole("button", { name: "Upper" }));
    fireEvent.click(screen.getByRole("radio", { name: "30" }));
    fireEvent.click(screen.getByRole("radio", { name: "Bodyweight only" }));
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    fireEvent.click(screen.getByRole("radio", { name: "15 min" }));
    await waitFor(() => expect(lastChoices()).toMatchObject({ focus: "upper", minutes: 30, place: "bodyweight", finisher: { type: "running", minutes: 15 } }));
  });

  it("muscle mode needs a muscle before it asks the server", async () => {
    render(<QuickWorkoutForm placeLabel="Big gym" finisherTypes={[]} />);
    await screen.findByText("Romanian Deadlift");
    const calls = previewQuickWorkout.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Pick muscles" }));
    expect(screen.getByText("Pick at least one muscle.")).toBeTruthy();
    expect((startButton() as HTMLButtonElement).disabled).toBe(true);
    expect(previewQuickWorkout.mock.calls.length).toBe(calls);
    fireEvent.click(screen.getByRole("button", { name: "Arms" }));
    fireEvent.click(screen.getByRole("button", { name: "Chest" }));
    await waitFor(() => expect(lastChoices()).toMatchObject({ focus: "muscles", muscles: ["chest", "arms"] }));
  });

  it("Shuffle asks for the next variant; a swap bumps only that slot", async () => {
    render(<QuickWorkoutForm placeLabel="Big gym" finisherTypes={[]} />);
    const ready = (name: string) => waitFor(() => expect((screen.getByRole("button", { name }) as HTMLButtonElement).disabled).toBe(false));
    await ready("Swap Lat Pulldown");
    fireEvent.click(screen.getByRole("button", { name: "Swap Lat Pulldown" }));
    await waitFor(() => expect(lastChoices().swaps).toEqual([0, 0, 1]));
    await ready("Shuffle");
    fireEvent.click(screen.getByRole("button", { name: "Shuffle" }));
    await waitFor(() => expect(lastChoices()).toMatchObject({ variant: 1, swaps: [] }));
  });

  it("shows recovery and equipment notes from the server", async () => {
    previewQuickWorkout.mockResolvedValue({
      ok: true,
      preview: preview({ short: true, skippedRecovering: ["Quads"], recoveringIncluded: ["Chest"], finisherUnavailable: true }),
    });
    render(<QuickWorkoutForm placeLabel="Big gym" finisherTypes={[]} />);
    expect(await screen.findByText("Left out while still recovering: Quads.")).toBeTruthy();
    expect(screen.getByText(/Still recovering, kept because nothing else fitted: Chest/)).toBeTruthy();
    expect(screen.getByText("Only 4 exercises fit this focus with your equipment.")).toBeTruthy();
  });

  it("an empty preview can't be started", async () => {
    previewQuickWorkout.mockResolvedValue({ ok: true, preview: preview({ exercises: [], short: true }) });
    render(<QuickWorkoutForm placeLabel="Big gym" finisherTypes={[]} />);
    expect(await screen.findByText(/Nothing in this focus fits your equipment/)).toBeTruthy();
    expect((startButton() as HTMLButtonElement).disabled).toBe(true);
  });

  it("Start sends the choices (not the preview) and is disabled while pending; errors show", async () => {
    let finish: (v: unknown) => void = () => {};
    startQuickWorkout.mockReturnValue(new Promise((r) => (finish = r)));
    render(<QuickWorkoutForm placeLabel="Big gym" finisherTypes={[]} />);
    await screen.findByText("Romanian Deadlift");
    await waitFor(() => expect((startButton() as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(startButton());
    expect(startQuickWorkout).toHaveBeenCalledWith({ focus: "full_body", muscles: [], minutes: 45, place: "mine", variant: 0, swaps: [], finisher: null });
    await waitFor(() => expect((screen.getByRole("button", { name: "Starting…" }) as HTMLButtonElement).disabled).toBe(true));
    await act(async () => finish({ ok: false, error: "Couldn't start the workout. Please try again." }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Couldn't start the workout");
  });

  it("Start is disabled while a preview is loading", async () => {
    let resolve: (v: unknown) => void = () => {};
    previewQuickWorkout.mockReturnValue(new Promise((r) => (resolve = r)));
    render(<QuickWorkoutForm placeLabel="Big gym" finisherTypes={[]} />);
    expect((startButton() as HTMLButtonElement).disabled).toBe(true);
    await act(async () => resolve({ ok: true, preview: preview() }));
    await waitFor(() => expect((startButton() as HTMLButtonElement).disabled).toBe(false));
  });
});
