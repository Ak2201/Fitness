// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const deleteWorkoutPhoto = vi.fn<(input: unknown) => Promise<{ ok: true }>>(async () => ({ ok: true }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/app/(app)/workout/history/photoActions", () => ({ addWorkoutPhoto: vi.fn(), deleteWorkoutPhoto: (i: unknown) => deleteWorkoutPhoto(i) }));

const { WorkoutPhotoGallery } = await import("./WorkoutPhotoGallery");
const W = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const U = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const photo = (n: number) => ({ id: `0000000${n}-0000-4000-8000-000000000000`, url: `https://example.test/${n}.jpg`, width: 1200, height: 1600 });

afterEach(() => {
  cleanup();
  deleteWorkoutPhoto.mockClear();
});

describe("WorkoutPhotoGallery", () => {
  it("offers Add photo with a privacy note when there are none", () => {
    render(<WorkoutPhotoGallery workoutId={W} userId={U} photos={[]} />);
    expect(screen.getByRole("heading", { name: "Photos" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add photo" })).toBeTruthy();
    expect(screen.getByText(/Location data is removed/)).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Workout photos" })).toBeNull();
  });

  it("shows thumbnails with a count and hides Add photo at six", () => {
    render(<WorkoutPhotoGallery workoutId={W} userId={U} photos={[1, 2, 3, 4, 5, 6].map(photo)} />);
    expect(screen.getAllByRole("button", { name: /^Open photo \d of 6$/ })).toHaveLength(6);
    expect(screen.getByText("6 of 6")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add photo" })).toBeNull();
    expect(screen.getByText(/most for one workout/)).toBeTruthy();
  });

  it("opens a viewer that moves between photos, closes on Escape and gives focus back", () => {
    render(<WorkoutPhotoGallery workoutId={W} userId={U} photos={[photo(1), photo(2)]} />);
    const thumb = screen.getByRole("button", { name: "Open photo 2 of 2" });
    fireEvent.click(thumb);
    const dialog = screen.getByRole("dialog", { name: "Photo 2 of 2" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: "Next photo" }));
    expect(screen.getByRole("dialog", { name: "Photo 1 of 2" })).toBeTruthy();
    fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    expect(screen.getByRole("dialog", { name: "Photo 2 of 2" })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("deletes only after a second, explicit tap", async () => {
    render(<WorkoutPhotoGallery workoutId={W} userId={U} photos={[photo(1)]} />);
    fireEvent.click(screen.getByRole("button", { name: "Open photo 1 of 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete this photo" }));
    expect(deleteWorkoutPhoto).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete permanently" }));
    await vi.waitFor(() => expect(deleteWorkoutPhoto).toHaveBeenCalledWith({ id: photo(1).id }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
