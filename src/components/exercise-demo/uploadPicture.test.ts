import { afterEach, describe, expect, it, vi } from "vitest";

const U = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const uploads: [string, string][] = [];
let session: { user: { id: string } } | null = { user: { id: U } };
let uploadError: unknown = null;
const setExerciseImage = vi.fn<(input: unknown) => Promise<{ ok: true } | { ok: false; error: string }>>(async () => ({ ok: true }));
const reencodePhoto = vi.fn<(file: File) => Promise<{ blob: Blob; width: number; height: number }>>(async () => ({ blob: new Blob(["x"], { type: "image/jpeg" }), width: 10, height: 10 }));

vi.mock("@/app/(app)/workout/exercises/imageActions", () => ({ setExerciseImage: (i: unknown) => setExerciseImage(i) }));
vi.mock("@/components/workout/photos/reencode", () => ({ reencodePhoto: (f: File) => reencodePhoto(f) }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session } }) },
    storage: {
      from: (bucket: string) => ({
        upload: async (path: string) => {
          uploads.push([bucket, path]);
          return { error: uploadError };
        },
      }),
    },
  }),
}));

const { uploadExercisePicture, UPLOAD_FAILED } = await import("./uploadPicture");
const file = new File(["x"], "a.png", { type: "image/png" });

afterEach(() => {
  uploads.length = 0;
  session = { user: { id: U } };
  uploadError = null;
  vi.clearAllMocks();
});

describe("uploadExercisePicture", () => {
  it("re-encodes, uploads to the signed-in user's own exercises folder, then links the picture", async () => {
    expect(await uploadExercisePicture("custom-aaaaaaaaaa", file)).toEqual({ ok: true });
    expect(reencodePhoto).toHaveBeenCalledWith(file);
    expect(uploads).toHaveLength(1);
    expect(uploads[0][0]).toBe("progress-photos");
    expect(uploads[0][1]).toMatch(new RegExp(`^${U}/exercises/[0-9a-f-]{36}\\.jpg$`));
    expect(setExerciseImage).toHaveBeenCalledWith({ slug: "custom-aaaaaaaaaa", path: uploads[0][1] });
  });

  it("refuses when signed out, without uploading", async () => {
    session = null;
    const r = await uploadExercisePicture("custom-aaaaaaaaaa", file);
    expect(r.ok).toBe(false);
    expect(uploads).toHaveLength(0);
    expect(setExerciseImage).not.toHaveBeenCalled();
  });

  it("does not link anything when the upload or the re-encoding fails, and never throws", async () => {
    uploadError = { message: "nope" };
    expect(await uploadExercisePicture("custom-aaaaaaaaaa", file)).toEqual({ ok: false, error: UPLOAD_FAILED });
    expect(setExerciseImage).not.toHaveBeenCalled();
    reencodePhoto.mockRejectedValueOnce(new Error("not an image"));
    expect(await uploadExercisePicture("custom-aaaaaaaaaa", file)).toEqual({ ok: false, error: UPLOAD_FAILED });
  });

  it("passes on the server's refusal", async () => {
    setExerciseImage.mockResolvedValueOnce({ ok: false, error: "That exercise wasn't found." });
    expect(await uploadExercisePicture("custom-aaaaaaaaaa", file, U)).toEqual({ ok: false, error: "That exercise wasn't found." });
  });
});
