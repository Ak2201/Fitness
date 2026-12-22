// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_WORKOUT_SETTINGS, type WorkoutSettings } from "@/lib/workouts/settings";

const saveWorkoutSettings = vi.fn();
vi.mock("./actions", () => ({ saveWorkoutSettings: (...a: unknown[]) => saveWorkoutSettings(...a) }));

import { WorkoutSettingsForm } from "./WorkoutSettingsForm";

const initial = (): WorkoutSettings => structuredClone(DEFAULT_WORKOUT_SETTINGS);
const sent = () => saveWorkoutSettings.mock.calls[0][0] as WorkoutSettings;
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save workout settings" }));
const steps = () => within(screen.getByRole("list", { name: "Warm-up steps" })).getAllByRole("listitem");

beforeEach(() => saveWorkoutSettings.mockReset().mockResolvedValue({ ok: true }));
afterEach(cleanup);

describe("WorkoutSettingsForm", () => {
  it("edits rest, switches and choices and sends every field", async () => {
    render(<WorkoutSettingsForm initial={initial()} unit="kg" />);
    fireEvent.change(screen.getByLabelText("Default rest"), { target: { value: "120" } });
    fireEvent.change(screen.getByLabelText("Rest after a warm-up set"), { target: { value: "45" } });
    fireEvent.click(screen.getByRole("switch", { name: /Rest after a drop set/ }));
    fireEvent.click(screen.getByRole("switch", { name: /Sound when rest ends/ }));
    fireEvent.click(screen.getByRole("switch", { name: /Show RPE column/ }));
    fireEvent.click(screen.getByRole("switch", { name: /Vibrate when rest ends/ }));
    fireEvent.click(screen.getByRole("switch", { name: /Keep screen on/ }));
    fireEvent.click(screen.getByRole("switch", { name: /Jump to the next exercise in a superset/ }));
    fireEvent.click(screen.getByRole("radio", { name: "Sunday" }));
    fireEvent.click(screen.getByRole("radio", { name: "Same routine" }));
    save();
    expect(await screen.findByRole("status")).toBeTruthy();
    expect(sent()).toMatchObject({
      defaultRestSeconds: 120,
      warmupRestSeconds: 45,
      restAfterDropSet: true,
      sound: false,
      vibration: false,
      showRpe: true,
      keepScreenOn: false,
      firstDayOfWeek: "sun",
      previousFrom: "routine",
      supersetAutoScroll: false,
    });
  });

  it("keeps a saved rest that isn't one of the choices, and 'Same as default' sends null", async () => {
    render(<WorkoutSettingsForm initial={{ ...initial(), defaultRestSeconds: 100, warmupRestSeconds: 60 }} unit="kg" />);
    expect((screen.getByLabelText("Default rest") as HTMLSelectElement).value).toBe("100");
    fireEvent.change(screen.getByLabelText("Rest after a warm-up set"), { target: { value: "" } });
    save();
    await screen.findByRole("status");
    expect(sent()).toMatchObject({ defaultRestSeconds: 100, warmupRestSeconds: null });
  });

  it("adds and removes plates and bars per unit", async () => {
    render(<WorkoutSettingsForm initial={initial()} unit="kg" />);
    fireEvent.click(screen.getByRole("button", { name: "Remove 1.25 kg plate" }));
    fireEvent.change(screen.getByLabelText("Add a plate (kg)"), { target: { value: "0,5" } });
    fireEvent.click(screen.getByRole("button", { name: "Add plate (kg)" }));
    fireEvent.change(screen.getByLabelText("Add a plate (kg)"), { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: "Add plate (kg)" }));
    expect(screen.getByRole("alert").textContent).toBe("That one is already on the list.");
    fireEvent.click(screen.getByRole("button", { name: "Make the 15 kg bar the default" }));
    fireEvent.click(screen.getByRole("radio", { name: "Pounds" }));
    fireEvent.change(screen.getByLabelText("Add a bar (lb)"), { target: { value: "15" } });
    fireEvent.click(screen.getByRole("button", { name: "Add bar (lb)" }));
    save();
    await screen.findByRole("status");
    expect(sent().plates).toEqual({ kg: [25, 20, 15, 10, 5, 2.5, 0.5], lb: [45, 35, 25, 10, 5, 2.5] });
    expect(sent().bars).toEqual({ kg: [15, 20, 10], lb: [45, 35, 25, 15] });
  });

  it("won't remove the last plate", () => {
    render(<WorkoutSettingsForm initial={{ ...initial(), plates: { kg: [20], lb: [45] } }} unit="kg" />);
    expect((screen.getByRole("button", { name: "Remove 20 kg plate" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("warm-up steps: change, reorder, add up to 6, remove, reset", async () => {
    render(<WorkoutSettingsForm initial={initial()} unit="kg" />);
    expect(steps()).toHaveLength(4);
    expect(screen.getByText(/This is not medical advice\./)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Step 2 weight"), { target: { value: "50" } });
    fireEvent.change(screen.getByLabelText("Step 2 reps"), { target: { value: "6" } });
    fireEvent.click(screen.getByRole("button", { name: "Move step 2 up" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove step 4" }));
    save();
    await screen.findByRole("status");
    expect(sent().warmupSteps).toEqual([
      { percent: 50, reps: 6 },
      { percent: 0, reps: 10 },
      { percent: 60, reps: 5 },
    ]);

    const add = screen.getByRole("button", { name: "Add step" });
    for (let i = 0; i < 5; i++) fireEvent.click(add);
    expect(steps()).toHaveLength(6);
    expect((add as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Reset steps" }));
    expect(steps()).toHaveLength(4);
  });

  it("shows the server's error", async () => {
    saveWorkoutSettings.mockResolvedValue({ ok: false, error: "Couldn't save that. Please try again." });
    render(<WorkoutSettingsForm initial={initial()} unit="lb" />);
    save();
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn't save that.");
  });
});

describe("WorkoutSettingsForm: Phase 16 options", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    // jsdom has no service worker; remove the fake one a test put on navigator.
    delete (navigator as unknown as Record<string, unknown>).serviceWorker;
  });

  it("turns on the lock-screen rest alert, says how it works and sends it", async () => {
    render(<WorkoutSettingsForm initial={initial()} unit="kg" />);
    expect(screen.queryByTestId("rest-alert-device")).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: /Rest alert on lock screen/ }));
    const box = screen.getByTestId("rest-alert-device");
    expect(box.textContent).toMatch(/within about 10–20 seconds/);
    expect(box.textContent).toMatch(/only in the app added to your Home Screen/);
    // jsdom can't show notifications at all.
    expect(await within(box).findByText("This browser can't show notifications.")).toBeTruthy();
    save();
    await screen.findByRole("status");
    expect(sent().restAlertPush).toBe(true);
  });

  it("offers the notifications set-up when this device isn't subscribed yet", async () => {
    vi.stubGlobal("PushManager", function PushManager() {});
    vi.stubGlobal("Notification", { permission: "default" });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { getRegistration: async () => ({ pushManager: { getSubscription: async () => null } }) },
    });
    render(<WorkoutSettingsForm initial={{ ...initial(), restAlertPush: true }} unit="kg" />);
    const link = await screen.findByRole("link", { name: "Turn on notifications" });
    expect(link.getAttribute("href")).toBe("/more/reminders");
    expect(screen.getByText("Notifications aren't on for this device yet.")).toBeTruthy();
  });

  it("says when this device is ready", async () => {
    vi.stubGlobal("PushManager", function PushManager() {});
    vi.stubGlobal("Notification", { permission: "granted" });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { getRegistration: async () => ({ pushManager: { getSubscription: async () => ({ endpoint: "https://push.example/x" }) } }) },
    });
    render(<WorkoutSettingsForm initial={{ ...initial(), restAlertPush: true }} unit="kg" />);
    expect(await screen.findByText("Notifications are on for this device.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Turn on notifications" })).toBeNull();
  });

  it("chooses the number entry and links to exercises to avoid", async () => {
    render(<WorkoutSettingsForm initial={{ ...initial(), avoidExercises: ["barbell-back-squat", "dips"] }} unit="kg" />);
    expect(screen.getByRole("radio", { name: "Phone keyboard" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "FitPlan keypad" }));
    const avoid = screen.getByRole("link", { name: /Exercises to avoid/ });
    expect(avoid.getAttribute("href")).toBe("/more/workout-settings/avoid");
    expect(avoid.textContent).toContain("2 left out of suggestions and swaps");
    save();
    await screen.findByRole("status");
    expect(sent()).toMatchObject({ keypad: "app", restAlertPush: false, avoidExercises: ["barbell-back-squat", "dips"] });
  });
});
