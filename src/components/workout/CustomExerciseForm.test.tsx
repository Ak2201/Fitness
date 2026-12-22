// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

type Result = { ok: true; id?: string } | { ok: false; error: string };
const createCustomExercise = vi.fn<(input: unknown) => Promise<Result>>(async () => ({ ok: true, id: "custom-0a1b2c3d4e" }));
const updateCustomExercise = vi.fn<(input: unknown) => Promise<Result>>(async () => ({ ok: true }));
const uploadExercisePicture = vi.fn<(slug: string, file: File) => Promise<{ ok: true } | { ok: false; error: string }>>(async () => ({ ok: true }));
vi.mock("@/app/(app)/workout/actions", () => ({ createCustomExercise: (i: unknown) => createCustomExercise(i) }));
vi.mock("@/app/(app)/workout/exercises/actions", () => ({ updateCustomExercise: (i: unknown) => updateCustomExercise(i) }));
vi.mock("@/components/exercise-demo/uploadPicture", () => ({ uploadExercisePicture: (slug: string, file: File) => uploadExercisePicture(slug, file) }));

const { CustomExerciseForm } = await import("./CustomExerciseForm");
const photo = new File(["x"], "my-machine.png", { type: "image/png" });

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderCreate() {
  const onDone = vi.fn();
  const { container } = render(<CustomExerciseForm mode={{ kind: "create", initialName: "Zorbik Press", onDone }} onCancel={vi.fn()} />);
  return { onDone, fileInput: container.querySelector("input[type=file]") as HTMLInputElement };
}

describe("CustomExerciseForm picture", () => {
  it("creates the exercise first, then uploads the chosen picture for it, then finishes", async () => {
    const user = userEvent.setup();
    const { onDone, fileInput } = renderCreate();
    expect(screen.getByRole("button", { name: "Add a picture" })).toBeTruthy();
    await user.upload(fileInput, photo);
    expect(screen.getByText("my-machine.png")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith("custom-0a1b2c3d4e"));
    expect(createCustomExercise).toHaveBeenCalledTimes(1);
    expect(uploadExercisePicture).toHaveBeenCalledWith("custom-0a1b2c3d4e", photo);
    expect(createCustomExercise.mock.invocationCallOrder[0]).toBeLessThan(uploadExercisePicture.mock.invocationCallOrder[0]);
  });

  it("skips the upload when no picture was chosen, or the chosen one was removed", async () => {
    const user = userEvent.setup();
    const { onDone, fileInput } = renderCreate();
    await user.upload(fileInput, photo);
    await user.click(screen.getByRole("button", { name: "Remove the chosen picture" }));
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(uploadExercisePicture).not.toHaveBeenCalled();
  });

  it("keeps the exercise when the picture fails: says so and only offers to continue (never creates twice)", async () => {
    uploadExercisePicture.mockResolvedValueOnce({ ok: false, error: "Couldn't upload that picture. Check your connection and try again." });
    const user = userEvent.setup();
    const { onDone, fileInput } = renderCreate();
    await user.upload(fileInput, photo);
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/The exercise is saved, but the picture wasn.t/));
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(onDone).toHaveBeenCalledWith("custom-0a1b2c3d4e");
    expect(createCustomExercise).toHaveBeenCalledTimes(1);
  });

  it("does not upload when creating fails", async () => {
    createCustomExercise.mockResolvedValueOnce({ ok: false, error: "Name is required" });
    const user = userEvent.setup();
    const { onDone, fileInput } = renderCreate();
    await user.upload(fileInput, photo);
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Name is required"));
    expect(uploadExercisePicture).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it("uploads a new picture for an existing exercise after saving the edit", async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    const { container } = render(
      <CustomExerciseForm
        mode={{
          kind: "edit",
          exercise: { slug: "custom-aaaaaaaaaa", name: "Zorbik", primaryMuscle: "chest", secondaryMuscles: [], equipment: "machine", mechanic: "compound", trackingType: "weight_reps" },
          onDone,
        }}
        onCancel={vi.fn()}
      />,
    );
    await user.upload(container.querySelector("input[type=file]") as HTMLInputElement, photo);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(updateCustomExercise).toHaveBeenCalledWith(expect.objectContaining({ slug: "custom-aaaaaaaaaa" }));
    expect(uploadExercisePicture).toHaveBeenCalledWith("custom-aaaaaaaaaa", photo);
  });
});
