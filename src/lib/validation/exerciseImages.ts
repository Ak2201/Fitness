import { z } from "zod";
import { EXERCISE_IMAGE_PATH } from "@/lib/exercises/images";

const customSlug = z.string().max(80).regex(/^custom-[a-z0-9]+(-[a-z0-9]+)*$/, "Unknown exercise");

/** A picture the browser already uploaded to '<user id>/exercises/<uuid>.jpg'; the action checks the folder is the user's own. */
export const setExerciseImageSchema = z.object({
  slug: customSlug,
  path: z.string().regex(EXERCISE_IMAGE_PATH, "Unexpected file name"),
});

/** One of your custom exercises, by slug. */
export const exerciseImageSlugSchema = z.object({ slug: customSlug });
