// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const setAvoidExercise = vi.fn();
vi.mock("./actions", () => ({ setAvoidExercise: (...a: unknown[]) => setAvoidExercise(...a) }));

import { AvoidExercises, type AvoidOption } from "./AvoidExercises";

const options: AvoidOption[] = [
  { slug: "barbell-back-squat", name: "Barbell back squat", primaryMuscle: "quads", equipment: "barbell" },
  { slug: "overhead-press", name: "Overhead press", primaryMuscle: "shoulders", equipment: "barbell" },
  { slug: "custom-1", name: "My sled push", primaryMuscle: "quads", equipment: "machine", custom: true },
];

beforeEach(() => setAvoidExercise.mockReset());
afterEach(cleanup);

describe("AvoidExercises", () => {
  it("searches, adds and removes, saving each change on the server", async () => {
    setAvoidExercise.mockResolvedValueOnce({ ok: true, avoid: ["overhead-press"] });
    render(<AvoidExercises options={options} initial={[]} />);
    expect(screen.getByText(/No exercises on your list/)).toBeTruthy();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search exercises" }), { target: { value: "overhead" } });
    const results = screen.getByRole("list", { name: "Search results" });
    expect(within(results).getAllByRole("listitem")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Avoid Overhead press" }));
    expect(setAvoidExercise).toHaveBeenCalledWith({ slug: "overhead-press", avoid: true });
    await screen.findByText("Overhead press added to your list.");
    expect(screen.getByRole("heading", { name: "Avoiding (1/50)" })).toBeTruthy();
    // Already avoided: no longer offered in the results.
    expect(screen.queryByRole("button", { name: "Avoid Overhead press" })).toBeNull();

    setAvoidExercise.mockResolvedValueOnce({ ok: true, avoid: [] });
    fireEvent.click(screen.getByRole("button", { name: "Remove Overhead press from your list" }));
    expect(setAvoidExercise).toHaveBeenLastCalledWith({ slug: "overhead-press", avoid: false });
    await screen.findByText("Overhead press removed from your list.");
  });

  it("shows the server's error and keeps the list", async () => {
    setAvoidExercise.mockResolvedValueOnce({ ok: false, error: "Couldn't save that. Please try again." });
    render(<AvoidExercises options={options} initial={["barbell-back-squat", "custom-gone"]} />);
    expect(screen.getByText("Exercise no longer available")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove Barbell back squat from your list" }));
    await waitFor(() => expect(screen.getByText("Couldn't save that. Please try again.")).toBeTruthy());
    expect(screen.getByText("Barbell back squat")).toBeTruthy();
  });
});
