import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/types/database";
import type { CardioPlan } from "./cardio";
import type { ProgressionRule } from "./progression";

type Client = SupabaseClient<Database>;

export interface LoadedSession extends Tables<"program_sessions"> {
  exercises: Tables<"program_exercises">[];
}

export interface LoadedProgram {
  program: Omit<Tables<"workout_programs">, "progression" | "cardio_plan"> & {
    progression: ProgressionRule;
    cardio_plan: CardioPlan;
  };
  sessions: LoadedSession[];
}

/** jsonb columns are written only by create_program from buildProgram output, so their shape is known. */
const asProgram = (row: Tables<"workout_programs">) => row as unknown as LoadedProgram["program"];

/** The program for a plan with its sessions (by weekday) and exercises (by position). RLS-scoped. */
export async function getProgramForPlan(supabase: Client, planId: string): Promise<LoadedProgram | null> {
  const { data: program, error } = await supabase.from("workout_programs").select("*").eq("plan_id", planId).maybeSingle();
  if (error) throw new Error(`getProgramForPlan failed (${error.code})`);
  if (!program) return null;

  const { data: sessions, error: sErr } = await supabase
    .from("program_sessions")
    .select("*")
    .eq("program_id", program.id)
    .order("day_of_week");
  if (sErr) throw new Error(`program_sessions failed (${sErr.code})`);

  const ids = (sessions ?? []).map((s) => s.id);
  const { data: exercises, error: eErr } = ids.length
    ? await supabase.from("program_exercises").select("*").in("session_id", ids).order("position")
    : { data: [], error: null };
  if (eErr) throw new Error(`program_exercises failed (${eErr.code})`);

  return {
    program: asProgram(program),
    sessions: (sessions ?? []).map((s) => ({ ...s, exercises: (exercises ?? []).filter((e) => e.session_id === s.id) })),
  };
}

/** One session with its exercises and the program it belongs to. RLS-scoped. */
export async function getSession(supabase: Client, sessionId: string) {
  const { data: session, error } = await supabase.from("program_sessions").select("*").eq("id", sessionId).maybeSingle();
  if (error) throw new Error(`getSession failed (${error.code})`);
  if (!session) return null;
  const [{ data: exercises }, { data: program }] = await Promise.all([
    supabase.from("program_exercises").select("*").eq("session_id", sessionId).order("position"),
    supabase.from("workout_programs").select("*").eq("id", session.program_id).maybeSingle(),
  ]);
  if (!program) return null;
  return {
    session,
    exercises: exercises ?? [],
    program: asProgram(program),
  };
}

/** Weekdays (1 = Mon) with a lifting session in the plan's program, or null if it has no program. */
export async function getLiftingDays(supabase: Client, planId: string): Promise<number[] | null> {
  const { data: program } = await supabase.from("workout_programs").select("id").eq("plan_id", planId).maybeSingle();
  if (!program) return null;
  const { data } = await supabase
    .from("program_sessions")
    .select("day_of_week")
    .eq("program_id", program.id)
    .eq("kind", "lifting");
  return (data ?? []).map((s) => s.day_of_week);
}
