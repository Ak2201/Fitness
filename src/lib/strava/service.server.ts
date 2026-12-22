import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logFailure } from "@/lib/log";
import { getUnits } from "@/lib/units/queries";
import { getExerciseInfo, getWorkoutWithSets } from "@/lib/workouts/queries";
import { buildShareCard } from "@/lib/workouts/shareCard";
import type { Database } from "@/types/database";
import { buildWorkoutActivity, isPendingStrava, isStaleClaim, pendingClaim, planImport } from "./activity";
import { createStravaApi, nearLimit, type StravaApi, type StravaFailure } from "./api";
import { stravaConfig, type StravaConfig } from "./config";
import { canRead, canUpload, grantedScopes } from "./oauth";
import { needsRefresh, openStravaTokens, sealStravaTokens, type StravaTokens } from "./tokens";

/**
 * Strava on the server, as the signed-in user (RLS decides which rows are visible). Tokens are opened here and never
 * leave the server. Failures are logged by step and status only; Strava's response bodies are never logged.
 */
type Client = SupabaseClient<Database>;
export interface StravaDeps {
  config?: StravaConfig | null;
  api?: StravaApi;
  now?: Date;
}
export type StravaProblem = "off" | "not_connected" | "reconnect" | "no_scope" | "rate_limited" | "unavailable" | "already" | "sending" | "not_finished" | "invalid" | "failed";
export type StravaOutcome<T = object> = ({ ok: true } & T) | { ok: false; problem: StravaProblem; error: string };

export const PROBLEM_TEXT: Record<StravaProblem, string> = {
  off: "Strava isn't set up on this server yet.",
  not_connected: "Connect Strava first, under More → Connections.",
  reconnect: "Strava needs you to connect again, under More → Connections.",
  no_scope: "Strava didn't give permission for this. Connect again and allow it.",
  rate_limited: "Strava is busy right now. Try again in about 15 minutes.",
  unavailable: "Couldn't reach Strava. Please try again.",
  already: "This workout is already on Strava.",
  sending: "This workout is being sent to Strava.",
  not_finished: "Only finished workouts can be sent to Strava.",
  invalid: "This workout has no start time or duration that Strava can take.",
  failed: "Couldn't save that. Please try again.",
};
const fail = (problem: StravaProblem): { ok: false; problem: StravaProblem; error: string } => ({ ok: false, problem, error: PROBLEM_TEXT[problem] });
/** For the token refresh: a refused refresh token means the user has to connect again. */
const fromRefresh = (reason: StravaFailure): StravaProblem => (reason === "rate_limited" ? "rate_limited" : reason === "unavailable" ? "unavailable" : "reconnect");
/** For API calls: only 401/403 mean "connect again"; another 4xx is a plain failure. */
const fromCall = (reason: StravaFailure): StravaProblem =>
  reason === "rate_limited" ? "rate_limited" : reason === "unavailable" ? "unavailable" : reason === "unauthorized" ? "reconnect" : "failed";

function setup(deps: StravaDeps) {
  const config = deps.config === undefined ? stravaConfig() : deps.config;
  if (!config) return null;
  return { config, api: deps.api ?? createStravaApi(config), now: deps.now ?? new Date() };
}

export interface StravaStatus {
  enabled: boolean;
  connection: { athleteId: number; autoUpload: boolean; canUpload: boolean; canRead: boolean; connectedAt: string } | null;
}

/** For pages: is Strava set up, and is this user connected? Never includes the tokens. */
export async function getStravaStatus(supabase: Client, userId: string, deps: StravaDeps = {}): Promise<StravaStatus> {
  if (!setup(deps)) return { enabled: false, connection: null };
  const { data } = await supabase.from("strava_connections").select("athlete_id, auto_upload, scope, created_at").eq("user_id", userId).maybeSingle();
  if (!data) return { enabled: true, connection: null };
  const scopes = grantedScopes(data.scope);
  return { enabled: true, connection: { athleteId: data.athlete_id, autoUpload: data.auto_upload, canUpload: canUpload(scopes), canRead: canRead(scopes), connectedAt: data.created_at } };
}

/** After the OAuth callback: seal and store the tokens (one row per user). */
export async function saveStravaConnection(supabase: Client, userId: string, config: StravaConfig, c: { tokens: StravaTokens; athleteId: number; scope: string }) {
  const { error } = await supabase.from("strava_connections").upsert(
    {
      user_id: userId,
      athlete_id: c.athleteId,
      token_blob: sealStravaTokens(c.tokens, config.tokenKey),
      expires_at: new Date((c.tokens.expiresAt ?? 0) * 1000).toISOString(),
      scope: c.scope.slice(0, 200),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) logFailure("strava", "save connection", error);
  return !error;
}

type Ready = { ok: true; accessToken: string; scopes: string[]; autoUpload: boolean };

/** The user's access token, refreshed (and the rotated pair stored) when it is about to expire. */
async function accessToken(supabase: Client, userId: string, s: NonNullable<ReturnType<typeof setup>>): Promise<Ready | ReturnType<typeof fail>> {
  const { data: conn } = await supabase.from("strava_connections").select("token_blob, scope, auto_upload").eq("user_id", userId).maybeSingle();
  if (!conn) return fail("not_connected");
  let tokens = openStravaTokens(conn.token_blob, s.config.tokenKey);
  if (!tokens) return fail("reconnect");
  if (needsRefresh(tokens, s.now.getTime())) {
    const fresh = await s.api.refresh(tokens.refreshToken);
    if (!fresh.ok) {
      logFailure("strava", "refresh", { status: fresh.status });
      return fail(fromRefresh(fresh.reason));
    }
    tokens = fresh.data;
    const { error } = await supabase
      .from("strava_connections")
      .update({ token_blob: sealStravaTokens(tokens, s.config.tokenKey), expires_at: new Date((tokens.expiresAt ?? 0) * 1000).toISOString(), updated_at: s.now.toISOString() })
      .eq("user_id", userId);
    if (error) {
      // Strava may have rotated the refresh token: without the new one saved, stop rather than use a stale pair later.
      logFailure("strava", "store refresh", error);
      return fail("failed");
    }
  }
  return { ok: true, accessToken: tokens.accessToken, scopes: grantedScopes(conn.scope), autoUpload: conn.auto_upload };
}

/**
 * Sends a finished workout to Strava as a manual weight-training activity, once. The row is claimed first
 * (strava_activity_id = pending, only where it is still empty), so two taps or the background upload plus a tap can't
 * create two activities. On failure the claim is released; on success the real id replaces it.
 */
export async function sendWorkoutToStrava(supabase: Client, userId: string, workoutId: string, zone: string | undefined, deps: StravaDeps = {}): Promise<StravaOutcome<{ activityId: number }>> {
  const s = setup(deps);
  if (!s) return fail("off");
  const { data: w } = await supabase.from("workout_logs").select("id, finished_at, strava_activity_id").eq("id", workoutId).maybeSingle();
  if (!w || !w.finished_at) return fail("not_finished");
  const previous = w.strava_activity_id;
  if (isPendingStrava(previous) && !isStaleClaim(previous, s.now)) return fail("sending");
  if (previous !== null && !isPendingStrava(previous)) return fail("already");

  const ready = await accessToken(supabase, userId, s);
  if (!ready.ok) return ready;
  if (!canUpload(ready.scopes)) return fail("no_scope");

  const activity = await activityFor(supabase, userId, workoutId, zone);
  if (!activity) return fail("invalid");

  // Claim only from the value just read (empty, or a stale claim), so exactly one request wins.
  const claim = pendingClaim(s.now);
  const claimQuery = supabase.from("workout_logs").update({ strava_activity_id: claim }).eq("id", workoutId).not("finished_at", "is", null);
  const { data: claimed, error: claimError } = await (previous === null ? claimQuery.is("strava_activity_id", null) : claimQuery.eq("strava_activity_id", previous)).select("id");
  if (claimError) {
    logFailure("strava", "claim", claimError);
    return fail("failed");
  }
  if (!claimed?.length) return fail("already");

  const created = await s.api.createActivity(ready.accessToken, activity);
  if (!created.ok) {
    logFailure("strava", "upload", { status: created.status });
    const { error } = await supabase.from("workout_logs").update({ strava_activity_id: null }).eq("id", workoutId).eq("strava_activity_id", claim);
    if (error) logFailure("strava", "release", error);
    return fail(fromCall(created.reason));
  }
  const { error: saveError } = await supabase.from("workout_logs").update({ strava_activity_id: created.data.id }).eq("id", workoutId).eq("strava_activity_id", claim);
  // The activity exists on Strava; if the id couldn't be stored the claim stays until it goes stale (10 minutes).
  if (saveError) logFailure("strava", "store id", saveError);
  return { ok: true, activityId: created.data.id };
}

/** The activity for one workout, built from its rows (the client sends nothing but the id). */
async function activityFor(supabase: Client, userId: string, workoutId: string, zone: string | undefined) {
  const data = await getWorkoutWithSets(supabase, workoutId);
  if (!data?.workout.finished_at || !data.workout.started_at) return null;
  const { workout, sets } = data;
  const { finished_at: finishedAt, started_at: startedAt } = data.workout;
  const slugs = [...new Set(sets.map((x) => x.exercise_slug))];
  const [info, units] = await Promise.all([getExerciseInfo(supabase, slugs), getUnits(supabase, userId)]);
  const card = buildShareCard(
    {
      name: workout.name,
      performedOn: workout.performed_on,
      durationSeconds: null,
      volumeKg: 0,
      setsDone: 0,
      records: 0,
      exercises: slugs.map((slug) => ({
        name: info(slug)?.name ?? slug,
        trackingType: info(slug)?.trackingType ?? "weight_reps",
        sets: sets
          .filter((x) => x.exercise_slug === slug)
          .map((x) => ({ weightKg: x.weight_kg, reps: x.reps, durationSeconds: x.duration_seconds, distanceM: x.distance_m, setType: x.set_type })),
      })),
    },
    units,
  );
  const elapsed = workout.duration_seconds ?? (Date.parse(finishedAt) - Date.parse(startedAt)) / 1000;
  return buildWorkoutActivity({ name: workout.name, startedAt, elapsedSeconds: elapsed, exercises: card.exercises }, zone);
}

/** Called in the background after a workout is finished: uploads only when the user switched auto-upload on. */
export async function autoUploadToStrava(supabase: Client, userId: string, workoutId: string, zone: string | undefined, deps: StravaDeps = {}): Promise<void> {
  try {
    if (!setup(deps)) return;
    const { data } = await supabase.from("strava_connections").select("auto_upload").eq("user_id", userId).maybeSingle();
    if (!data?.auto_upload) return;
    const r = await sendWorkoutToStrava(supabase, userId, workoutId, zone, deps);
    if (!r.ok && r.problem !== "already" && r.problem !== "sending") logFailure("strava", `auto upload ${r.problem}`);
  } catch (e) {
    logFailure("strava", "auto upload", e);
  }
}

export async function setStravaAutoUpload(supabase: Client, userId: string, on: boolean, deps: StravaDeps = {}): Promise<StravaOutcome> {
  if (!setup(deps)) return fail("off");
  const { data, error } = await supabase.from("strava_connections").update({ auto_upload: on, updated_at: new Date().toISOString() }).eq("user_id", userId).select("user_id");
  if (error) {
    logFailure("strava", "auto upload setting", error);
    return fail("failed");
  }
  return data?.length ? { ok: true } : fail("not_connected");
}

/** Disconnect: ask Strava to revoke our access (best effort), then delete the row with the sealed tokens. */
export async function disconnectStrava(supabase: Client, userId: string, deps: StravaDeps = {}): Promise<StravaOutcome> {
  const s = setup(deps);
  if (s) {
    const ready = await accessToken(supabase, userId, s);
    if (ready.ok) {
      const r = await s.api.deauthorize(ready.accessToken);
      if (!r.ok) logFailure("strava", "deauthorize", { status: r.status });
    }
  }
  const { error } = await supabase.from("strava_connections").delete().eq("user_id", userId);
  if (error) {
    logFailure("strava", "disconnect", error);
    return fail("failed");
  }
  return { ok: true };
}

const IMPORT_DAYS = 30;
const PAGE_SIZE = 100;
const MAX_PAGES = 3;

/**
 * Imports the last 30 days of Strava activities into activity_logs (source 'strava', external id "strava-<id>").
 *
 * NOT MOUNTED: activity_logs still only allows source 'manual' / 'apple_health_import' and Apple-style external ids
 * (see supabase/migrations/20261205000000_activity.sql), so these inserts are refused until a migration allows them.
 * The mapping and dedupe are tested in activity.test.ts.
 */
export async function importRecentStrava(supabase: Client, userId: string, deps: StravaDeps = {}): Promise<StravaOutcome<{ added: number; skipped: number; partial: boolean }>> {
  const s = setup(deps);
  if (!s) return fail("off");
  const ready = await accessToken(supabase, userId, s);
  if (!ready.ok) return ready;
  if (!canRead(ready.scopes)) return fail("no_scope");

  const after = s.now.getTime() / 1000 - IMPORT_DAYS * 86_400;
  const list = [];
  let partial = false;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const r = await s.api.listActivities(ready.accessToken, { after, page, perPage: PAGE_SIZE });
    if (!r.ok) {
      logFailure("strava", "list", { status: r.status });
      if (page === 1) return fail(fromCall(r.reason));
      partial = true;
      break;
    }
    list.push(...r.data);
    if (r.data.length < PAGE_SIZE) break;
    if (nearLimit(r.rate) || page === MAX_PAGES) {
      partial = true;
      break;
    }
  }

  const from = new Date(after * 1000 - 86_400_000).toISOString().slice(0, 10);
  const [{ data: known }, { data: uploaded }, { data: weight }] = await Promise.all([
    supabase.from("activity_logs").select("external_id").eq("source", "strava").gte("performed_on", from),
    supabase.from("workout_logs").select("strava_activity_id").gt("strava_activity_id", 0).gte("performed_on", from),
    supabase.from("body_metrics").select("weight_kg").order("measured_on", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const plan = planImport(list, {
    known: new Set((known ?? []).flatMap((k) => (k.external_id ? [k.external_id] : []))),
    uploaded: new Set((uploaded ?? []).flatMap((u) => (u.strava_activity_id ? [Number(u.strava_activity_id)] : []))),
    weightKg: weight?.weight_kg ? Number(weight.weight_kg) : null,
  });
  if (plan.rows.length) {
    const { error } = await supabase.from("activity_logs").upsert(plan.rows.map((r) => ({ ...r, user_id: userId })), { onConflict: "user_id,external_id", ignoreDuplicates: true });
    if (error) {
      logFailure("strava", "import", error);
      return fail("failed");
    }
  }
  const skipped = plan.skipped.duplicate + plan.skipped.ours + plan.skipped.invalid;
  return { ok: true, added: plan.rows.length, skipped, partial };
}
