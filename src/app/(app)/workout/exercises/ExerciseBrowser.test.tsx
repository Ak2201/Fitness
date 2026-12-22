// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXERCISES } from "@/lib/training/library";

const createCustomExercise = vi.fn();
const updateCustomExercise = vi.fn();
const setExerciseArchived = vi.fn();
const refresh = vi.fn();
vi.mock("@/app/(app)/workout/actions", () => ({ createCustomExercise: (...a: unknown[]) => createCustomExercise(...a) }));
vi.mock("@/app/(app)/workout/exercises/actions", () => ({
  updateCustomExercise: (...a: unknown[]) => updateCustomExercise(...a),
  setExerciseArchived: (...a: unknown[]) => setExerciseArchived(...a),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh, back: vi.fn() }) }));

const { ExerciseBrowser } = await import("./ExerciseBrowser");

const custom = [
  { slug: "custom-aaaaaaaaaa", name: "Sled Push", primaryMuscle: "quads", secondaryMuscles: ["glutes"], equipment: "machine", mechanic: "compound", trackingType: "weight_distance", archived: false },
  { slug: "custom-bbbbbbbbbb", name: "Old Landmine Press", primaryMuscle: "shoulders", secondaryMuscles: [], equipment: "barbell", mechanic: "compound", trackingType: "weight_reps", archived: true },
] as const;

const count = () => screen.getByText(/^\d+ exercises?$/).textContent;

beforeEach(() => {
  for (const f of [createCustomExercise, updateCustomExercise, setExerciseArchived, refresh]) f.mockReset();
});
afterEach(cleanup);

describe("ExerciseBrowser", () => {
  it("lists your exercises and the library, hiding archived ones", () => {
    render(<ExerciseBrowser custom={[...custom]} />);
    expect(count()).toBe(`${EXERCISES.length + 1} exercises`);
    expect(screen.getByRole("heading", { name: "Your exercises" })).toBeTruthy();
    expect(screen.getByText("Sled Push")).toBeTruthy();
    expect(screen.queryByText("Old Landmine Press")).toBeNull();
  });

  it("filters by muscle AND equipment, and clears them", async () => {
    const user = userEvent.setup();
    render(<ExerciseBrowser />);
    await user.click(within(screen.getByRole("group", { name: "Filter by muscle" })).getByRole("button", { name: "chest" }));
    await user.click(within(screen.getByRole("group", { name: "Filter by equipment" })).getByRole("button", { name: "dumbbell" }));
    const expected = EXERCISES.filter((e) => (e.primaryMuscle === "chest" || e.secondaryMuscles.includes("chest")) && e.equipment === "dumbbell");
    expect(count()).toBe(`${expected.length} exercise${expected.length === 1 ? "" : "s"}`);
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(count()).toBe(`${EXERCISES.length} exercises`);
  });

  it("searches by every word", async () => {
    const user = userEvent.setup();
    render(<ExerciseBrowser />);
    await user.type(screen.getByLabelText("Search exercises"), "press bench barbell");
    expect(screen.getByText("Barbell Bench Press")).toBeTruthy();
  });

  it("shows archived exercises on request and restores one", async () => {
    const user = userEvent.setup();
    setExerciseArchived.mockResolvedValue({ ok: true });
    render(<ExerciseBrowser custom={[...custom]} />);
    await user.click(screen.getByRole("button", { name: "Show archived (1)" }));
    expect(screen.getByRole("heading", { name: "Archived" })).toBeTruthy();
    await user.click(screen.getByText("Old Landmine Press"));
    await user.click(screen.getByRole("button", { name: "Restore Old Landmine Press" }));
    await waitFor(() => expect(setExerciseArchived).toHaveBeenCalledWith({ slug: "custom-bbbbbbbbbb", archived: false }));
    expect(refresh).toHaveBeenCalled();
    // The message lives at page level, so it survives the row moving lists after the refresh.
    expect(await screen.findByText(/Old Landmine Press restored/)).toBeTruthy();
  });

  it("archives and edits your own exercise", async () => {
    const user = userEvent.setup();
    setExerciseArchived.mockResolvedValue({ ok: true });
    updateCustomExercise.mockResolvedValue({ ok: true });
    render(<ExerciseBrowser custom={[...custom]} />);
    await user.click(screen.getByText("Sled Push"));
    await user.click(screen.getByRole("button", { name: "Edit Sled Push" }));
    const dialog = screen.getByRole("dialog", { name: "Edit exercise" });
    const name = within(dialog).getByLabelText("Name");
    await user.clear(name);
    await user.type(name, "Prowler Push");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(updateCustomExercise).toHaveBeenCalledWith(expect.objectContaining({ slug: "custom-aaaaaaaaaa", name: "Prowler Push", secondaryMuscles: ["glutes"], trackingType: "weight_distance" })),
    );
    await user.click(screen.getByRole("button", { name: "Archive Sled Push" }));
    await waitFor(() => expect(setExerciseArchived).toHaveBeenCalledWith({ slug: "custom-aaaaaaaaaa", archived: true }));
  });

  it("creates an exercise from the page", async () => {
    const user = userEvent.setup();
    createCustomExercise.mockResolvedValue({ ok: true, id: "custom-cccccccccc" });
    render(<ExerciseBrowser />);
    await user.click(screen.getByRole("button", { name: "Create exercise" }));
    const dialog = screen.getByRole("dialog", { name: "Create exercise" });
    await user.type(within(dialog).getByLabelText("Name"), "Sandbag Carry");
    await user.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() => expect(createCustomExercise).toHaveBeenCalledWith(expect.objectContaining({ name: "Sandbag Carry", workoutId: undefined })));
    expect(await screen.findByText(/Exercise created/)).toBeTruthy();
  });
});
