"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { saveProgramSchema } from "@/lib/validation/routineShare";
import { getProgram, programToRoutines } from "@/lib/workouts/routineLibrary";
import { createRoutine } from "@/lib/workouts/routineSave.server";

export type SaveProgramResult = { ok: true; folderId: string } | { ok: false; error: string };

const TRY_AGAIN = "Couldn't save the program. Please try again.";

/**
 * "Save to my routines" on an Explore program: a new folder named after the program with one routine per
 * program day. The program is looked up here by id (nothing but the id comes from the client). If a routine
 * can't be saved, the folder and what was saved so far are removed again.
 */
export async function saveProgramToRoutines(input: unknown): Promise<SaveProgramResult> {
  const parsed = saveProgramSchema.safeParse(input);
  const program = parsed.success ? getProgram(parsed.data.programId) : null;
  if (!program) return { ok: false, error: "That program isn't available." };
  const { supabase } = await requireUser();

  const { data: last } = await supabase.from("routine_folders").select("position").order("position", { ascending: false }).limit(1).maybeSingle();
  const { data: folder, error } = await supabase
    .from("routine_folders")
    .insert({ name: program.name.slice(0, 40), position: Math.min(999, (last?.position ?? -1) + 1) })
    .select("id")
    .single();
  if (error || !folder) {
    logFailure("explore", "folder", { code: error?.code });
    return { ok: false, error: TRY_AGAIN };
  }

  for (const r of programToRoutines(program)) {
    const saved = await createRoutine(supabase, { ...r, folderId: folder.id });
    if (!saved.ok) {
      logFailure("explore", "routine", { code: saved.code });
      await supabase.from("routines").delete().eq("folder_id", folder.id);
      await supabase.from("routine_folders").delete().eq("id", folder.id);
      return { ok: false, error: TRY_AGAIN };
    }
  }
  revalidatePath("/workout");
  return { ok: true, folderId: folder.id };
}
