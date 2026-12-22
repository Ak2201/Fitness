// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExercisePictureEditor } from "./ExercisePictureEditor";

const U = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const uploads: [string, string][] = [];
type Result = { ok: true } | { ok: false; error: string };
const setExerciseImage = vi.fn<(input: unknown) => Promise<Result>>(async () => ({ ok: true }));
const removeExerciseImage = vi.fn<(input: unknown) => Promise<Result>>(async () => ({ ok: true }));
const refresh = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/(app)/workout/exercises/imageActions", () => ({
  setExerciseImage: (i: unknown) => setExerciseImage(i),
  removeExerciseImage: (i: unknown) => removeExerciseImage(i),
}));
vi.mock("@/components/workout/photos/reencode", () => ({ reencodePhoto: async () => ({ blob: new Blob(["x"], { type: "image/jpeg" }), width: 10, height: 10 }) }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    storage: {
      from: (bucket: string) => ({
        upload: async (path: string) => {
          uploads.push([bucket, path]);
          return { error: null };
        },
      }),
    },
  }),
}));

afterEach(() => {
  cleanup();
  uploads.length = 0;
  vi.clearAllMocks();
});

describe("ExercisePictureEditor", () => {
  it("re-encodes and uploads to your own exercises folder, then links the picture", async () => {
    const { container } = render(<ExercisePictureEditor slug="custom-sled-push" userId={U} hasImage={false} />);
    expect(screen.getByRole("button", { name: "Add picture" })).toBeTruthy();
    await userEvent.upload(container.querySelector("input[type=file]") as HTMLInputElement, new File(["x"], "a.png", { type: "image/png" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Picture added."));
    expect(uploads).toHaveLength(1);
    expect(uploads[0][0]).toBe("progress-photos");
    expect(uploads[0][1]).toMatch(new RegExp(`^${U}/exercises/[0-9a-f-]{36}\\.jpg$`));
    expect(setExerciseImage).toHaveBeenCalledWith({ slug: "custom-sled-push", path: uploads[0][1] });
    expect(refresh).toHaveBeenCalled();
  });

  it("offers replace and remove when there is a picture, and shows errors", async () => {
    removeExerciseImage.mockResolvedValueOnce({ ok: false, error: "Couldn't save that. Please try again." });
    render(<ExercisePictureEditor slug="custom-sled-push" userId={U} hasImage />);
    expect(screen.getByRole("button", { name: "Replace picture" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Remove picture" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Couldn't save that. Please try again."));
    expect(removeExerciseImage).toHaveBeenCalledWith({ slug: "custom-sled-push" });
  });
});
