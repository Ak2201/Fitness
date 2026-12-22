"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { MAX_FAST_HOURS } from "@/lib/fasting/fasting";
import { logFailure } from "@/lib/log";
import { deleteFastSchema, endFastSchema, makeEditFastSchema, makeStartFastSchema } from "@/lib/validation/fasting";

export type FastActionResult = { ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> };

const HOUR_MS = 3_600_000;
/** fasting_logs check: started_at ≤ created_at + 5 minutes. */
const START_AFTER_LOGGED_MS = 5 * 60_000;
const ALREADY_RUNNING = "You already have a fast running. End it before starting a new one.";
const NOT_FOUND = "We couldn't find that fast. It may have been deleted.";

function invalid(issues: { path: PropertyKey[]; message: string }[]): FastActionResult {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
  return { ok: false, error: Object.values(fieldErrors)[0] ?? "Please check the times.", fieldErrors };
}

function failed(step: string, error: unknown): FastActionResult {
  logFailure("fasting", step, error);
  return { ok: false, error: "Couldn't save that. Please try again." };
}

function refresh() {
  revalidatePath("/food");
  revalidatePath("/food/fasting");
}

/** Starts a fast now, or at an earlier time ("I started earlier"). Only one fast can run at a time. */
export async function startFast(input: unknown): Promise<FastActionResult> {
  const { supabase, userId } = await requireUser();
  const now = new Date();
  const parsed = makeStartFastSchema(now).safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);

  const { data: running } = await supabase.from("fasting_logs").select("id").eq("user_id", userId).is("ended_at", null).maybeSingle();
  if (running) return { ok: false, error: ALREADY_RUNNING };

  const { error } = await supabase
    .from("fasting_logs")
    .insert({ user_id: userId, started_at: parsed.data.startedAt ?? now.toISOString(), goal_hours: parsed.data.goalHours });
  if (error?.code === "23505") return { ok: false, error: ALREADY_RUNNING };
  if (error) return failed("start", error);
  refresh();
  return { ok: true };
}

/** Ends a running fast at the server's clock. */
export async function endFast(input: unknown): Promise<FastActionResult> {
  const { supabase, userId } = await requireUser();
  const parsed = endFastSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { id } = parsed.data;

  const { data: fast, error: readError } = await supabase.from("fasting_logs").select("id, started_at, ended_at").eq("id", id).eq("user_id", userId).maybeSingle();
  if (readError) return failed("end-read", readError);
  if (!fast) return { ok: false, error: NOT_FOUND };
  if (fast.ended_at) return { ok: false, error: "That fast has already ended." };

  const now = new Date();
  const length = now.getTime() - Date.parse(fast.started_at);
  if (length > MAX_FAST_HOURS * HOUR_MS) return { ok: false, error: "This fast ran for more than 7 days. Set the time it ended instead." };
  if (length <= 0) return { ok: false, error: "This fast has only just started. Try again in a moment." };

  const { error } = await supabase.from("fasting_logs").update({ ended_at: now.toISOString() }).eq("id", id).eq("user_id", userId).is("ended_at", null);
  if (error) return failed("end", error);
  refresh();
  return { ok: true };
}

/** Changes when a fast started and ended (also ends a running one at the given time). */
export async function editFast(input: unknown): Promise<FastActionResult> {
  const { supabase, userId } = await requireUser();
  const parsed = makeEditFastSchema(new Date()).safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);
  const v = parsed.data;

  const { data: fast, error: readError } = await supabase.from("fasting_logs").select("id, created_at").eq("id", v.id).eq("user_id", userId).maybeSingle();
  if (readError) return failed("edit-read", readError);
  if (!fast) return { ok: false, error: NOT_FOUND };
  if (Date.parse(v.startedAt) > Date.parse(fast.created_at) + START_AFTER_LOGGED_MS) {
    const message = "The start can't be later than when you began tracking it. Delete the fast and start a new one instead.";
    return { ok: false, error: message, fieldErrors: { startedAt: message } };
  }

  const { error } = await supabase.from("fasting_logs").update({ started_at: v.startedAt, ended_at: v.endedAt }).eq("id", v.id).eq("user_id", userId);
  if (error?.code === "23514") return { ok: false, error: "Those times don't work for this fast. Please check them." };
  if (error) return failed("edit", error);
  refresh();
  return { ok: true };
}

export async function deleteFast(input: unknown): Promise<FastActionResult> {
  const { supabase, userId } = await requireUser();
  const parsed = deleteFastSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues);

  const { error } = await supabase.from("fasting_logs").delete().eq("id", parsed.data.id).eq("user_id", userId);
  if (error) return failed("delete", error);
  refresh();
  return { ok: true };
}
