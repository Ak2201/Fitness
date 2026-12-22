// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXERCISES } from "@/lib/training/library";

const createCustomExercise = vi.fn();
vi.mock("@/app/(app)/workout/actions", () => ({ createCustomExercise: (...a: unknown[]) => createCustomExercise(...a) }));
vi.mock("@/app/(app)/workout/exercises/actions", () => ({ updateCustomExercise: vi.fn() }));

const { ExercisePicker } = await import("./ExercisePicker");

const library = EXERCISES.map((e) => ({ slug: e.slug, name: e.name, primaryMuscle: e.primaryMuscle, equipment: e.equipment }));

function renderPicker(props: Partial<Parameters<typeof ExercisePicker>[0]> = {}) {
  const onPick = vi.fn();
  const onPickMany = vi.fn();
  render(<ExercisePicker open onClose={vi.fn()} title="Add exercise" exercises={library} exclude={new Set()} onPick={onPick} onPickMany={onPickMany} {...props} />);
  return { onPick, onPickMany, dialog: screen.getByRole("dialog") };
}

beforeEach(() => createCustomExercise.mockReset());
afterEach(cleanup);

describe("ExercisePicker", () => {
  it("selects several exercises in tap order and adds them together", async () => {
    const user = userEvent.setup();
    const { onPickMany, dialog } = renderPicker();
    await user.type(within(dialog).getByLabelText("Search exercises"), "Barbell Back Squat");
    await user.click(within(dialog).getByRole("button", { name: /Barbell Back Squat/ }));
    expect(within(dialog).getByRole("button", { name: "Add 1 exercise" })).toBeTruthy();
    await user.clear(within(dialog).getByLabelText("Search exercises"));
    await user.type(within(dialog).getByLabelText("Search exercises"), "Barbell Bench Press");
    await user.click(within(dialog).getByRole("button", { name: /^B Barbell Bench Press/ }));
    await user.click(within(dialog).getByRole("button", { name: "Add 2 exercises" }));
    expect(onPickMany).toHaveBeenCalledWith(["barbell-back-squat", "barbell-bench-press"], false);
  });

  it("filters by muscle AND equipment together", async () => {
    const user = userEvent.setup();
    const { dialog } = renderPicker();
    await user.click(within(within(dialog).getByRole("group", { name: "Filter by muscle" })).getByRole("button", { name: "chest" }));
    await user.click(within(within(dialog).getByRole("group", { name: "Filter by equipment" })).getByRole("button", { name: "cable" }));
    const names = within(dialog)
      .getAllByRole("button", { pressed: false })
      .map((b) => b.textContent ?? "")
      .filter((t) => t.includes("chest ·"));
    const expected = EXERCISES.filter((e) => e.primaryMuscle === "chest" && e.equipment === "cable");
    expect(expected.length).toBeGreaterThan(0);
    expect(names).toHaveLength(expected.length);
    for (const t of names) expect(t).toMatch(/chest · cable/);
  });

  it("lists the whole library when nothing is filtered (no hidden tail)", () => {
    const { dialog } = renderPicker();
    expect(within(dialog).getAllByRole("button", { pressed: false }).filter((b) => / · /.test(b.textContent ?? ""))).toHaveLength(EXERCISES.length);
  });

  it("replace mode picks one exercise straight away", async () => {
    const user = userEvent.setup();
    const { onPick, dialog } = renderPicker({ onPickMany: undefined, title: "Replace exercise" });
    await user.type(within(dialog).getByLabelText("Search exercises"), "Plank");
    await user.click(within(dialog).getAllByRole("button", { name: /Plank/ })[0]);
    expect(onPick).toHaveBeenCalledWith("plank");
  });

  it("creates a custom exercise with other muscles", async () => {
    const user = userEvent.setup();
    createCustomExercise.mockResolvedValue({ ok: true, id: "custom-0a1b2c3d4e" });
    const { onPick, dialog } = renderPicker({ onPickMany: undefined });
    await user.type(within(dialog).getByLabelText("Search exercises"), "Landmine Press");
    await user.click(within(dialog).getByRole("button", { name: /Create a custom exercise/ }));
    await user.selectOptions(within(dialog).getByLabelText("Main muscle"), "shoulders");
    await user.click(within(within(dialog).getByRole("group", { name: /Other muscles worked/ })).getByRole("button", { name: "triceps" }));
    await user.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() =>
      expect(createCustomExercise).toHaveBeenCalledWith(expect.objectContaining({ name: "Landmine Press", primaryMuscle: "shoulders", secondaryMuscles: ["triceps"] })),
    );
    expect(onPick).toHaveBeenCalledWith("custom-0a1b2c3d4e");
  });
});

describe("ExercisePicker with archived exercises", () => {
  it("never offers an archived custom exercise", async () => {
    const user = userEvent.setup();
    const { dialog } = renderPicker({
      exercises: [...library, { slug: "custom-aaaaaaaaaa", name: "Retired Press", primaryMuscle: "chest", equipment: "barbell", custom: true, archived: true }],
    });
    await user.type(within(dialog).getByLabelText("Search exercises"), "Retired");
    expect(within(dialog).queryByRole("button", { name: /Retired Press/ })).toBeNull();
    expect(within(dialog).getByText("No exercises match.")).toBeTruthy();
  });
});

describe("ExercisePicker with your own pictures", () => {
  it("shows the picture of a custom exercise that has one, and the drawing for the rest", async () => {
    const user = userEvent.setup();
    const { dialog } = renderPicker({
      exercises: [
        ...library,
        { slug: "custom-aaaaaaaaaa", name: "Zorbik Press", primaryMuscle: "chest", equipment: "machine", custom: true, imageUrl: "https://x.test/zorbik.jpg" },
        { slug: "custom-bbbbbbbbbb", name: "Zorbik Pull", primaryMuscle: "lats", equipment: "bodyweight", custom: true },
      ],
    });
    await user.type(within(dialog).getByLabelText("Search exercises"), "Zorbik");
    const withPicture = within(dialog).getByRole("button", { name: /Zorbik Press/ });
    expect(withPicture.querySelector("img")?.getAttribute("src")).toBe("https://x.test/zorbik.jpg");
    const drawn = within(dialog).getByRole("button", { name: /Zorbik Pull/ });
    expect(drawn.querySelector("img")).toBeNull();
    expect(drawn.querySelector("svg")).not.toBeNull();
  });
});
