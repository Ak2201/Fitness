/**
 * RLS isolation: user B must not be able to read, change, or delete user A's rows,
 * and signed-out (anon) requests must see nothing.
 *
 * Runs against the Supabase project in .env.local (hosted dev project). Creates two throwaway users
 * via the admin API (no emails sent) and deletes them afterwards.
 * Skips (with a message) when Supabase isn't configured/reachable so `npm run test:db` never hangs.
 */
import { createHash, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/types/database";

config({ path: ".env.local", quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const serviceKey = process.env.SUPABASE_SECRET_KEY;

async function reachable(): Promise<boolean> {
  if (!url || !anonKey || !serviceKey) return false;
  try {
    const res = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: anonKey },
      signal: AbortSignal.timeout(2000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const canRun = await reachable();
if (!canRun) {
  console.warn(
    "[rls.test] Skipping: Supabase not reachable. Fill .env.local with your project URL and keys.",
  );
}

type Client = SupabaseClient<Database>;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

describe.skipIf(!canRun)("RLS isolation", () => {
  let admin: Client;
  let anon: Client;
  let a: Client;
  let b: Client;
  let userA = "";
  let userB = "";
  let planA = "";
  let metricA = "";

  const passwords = new Map<string, { email: string; password: string }>();
  async function makeUser(): Promise<{ id: string; client: Client }> {
    const email = `rls-${randomUUID()}@example.test`;
    const password = randomUUID();
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error || !data.user) throw error ?? new Error("createUser failed");
    const client = createClient<Database>(url!, anonKey!, opts);
    const { error: signInError } = await client.auth.signInWithPassword({ email, password });
    if (signInError) throw signInError;
    passwords.set(data.user.id, { email, password });
    return { id: data.user.id, client };
  }

  beforeAll(async () => {
    admin = createClient<Database>(url!, serviceKey!, opts);
    anon = createClient<Database>(url!, anonKey!, opts);
    ({ id: userA, client: a } = await makeUser());
    ({ id: userB, client: b } = await makeUser());

    const profile = await a.from("profiles").update({ display_name: "A" }).eq("id", userA).select().single();
    expect(profile.error).toBeNull();

    const metric = await a
      .from("body_metrics")
      .insert({ user_id: userA, weight_kg: 80, measured_on: "2026-12-01" })
      .select("id")
      .single();
    expect(metric.error).toBeNull();
    metricA = metric.data!.id;

    const plan = await a
      .from("plans")
      .insert({
        user_id: userA,
        version: 1,
        goal: "lose",
        start_weight_kg: 80,
        target_weight_kg: 72,
        weekly_rate_kg: 0.5,
        bmr: 1780,
        tdee: 2759,
        calorie_target: 2209,
        protein_g: 144,
        fat_g: 61,
        carb_g: 271,
        training_days: 4,
        minutes_per_session: 60,
        cardio_types: ["walking"],
      })
      .select("id")
      .single();
    expect(plan.error).toBeNull();
    planA = plan.data!.id;
  });

  afterAll(async () => {
    if (!admin) return;
    for (const id of [userA, userB]) if (id) await admin.auth.admin.deleteUser(id);
  });

  it("A can read their own rows", async () => {
    expect((await a.from("profiles").select("id").eq("id", userA)).data).toHaveLength(1);
    expect((await a.from("body_metrics").select("id").eq("id", metricA)).data).toHaveLength(1);
    expect((await a.from("plans").select("id").eq("id", planA)).data).toHaveLength(1);
  });

  it("sign-up trigger created a profile for B", async () => {
    expect((await b.from("profiles").select("id")).data).toEqual([{ id: userB }]);
  });

  it("B cannot read A's rows", async () => {
    expect((await b.from("profiles").select("id").eq("id", userA)).data).toEqual([]);
    expect((await b.from("body_metrics").select("id")).data).toEqual([]);
    expect((await b.from("plans").select("id")).data).toEqual([]);
  });

  it("B cannot update A's rows", async () => {
    expect((await b.from("profiles").update({ display_name: "hacked" }).eq("id", userA).select()).data).toEqual([]);
    expect((await b.from("body_metrics").update({ weight_kg: 50 }).eq("id", metricA).select()).data).toEqual([]);
    expect((await b.from("plans").update({ calorie_target: 900 }).eq("id", planA).select()).data).toEqual([]);

    const check = await admin.from("plans").select("calorie_target").eq("id", planA).single();
    expect(check.data?.calorie_target).toBe(2209);
  });

  it("B cannot delete A's rows", async () => {
    await b.from("body_metrics").delete().eq("id", metricA);
    await b.from("plans").delete().eq("id", planA);
    await b.from("profiles").delete().eq("id", userA);
    expect((await admin.from("body_metrics").select("id").eq("id", metricA)).data).toHaveLength(1);
    expect((await admin.from("plans").select("id").eq("id", planA)).data).toHaveLength(1);
    expect((await admin.from("profiles").select("id").eq("id", userA)).data).toHaveLength(1);
  });

  it("B cannot insert rows owned by A", async () => {
    const r = await b.from("body_metrics").insert({ user_id: userA, weight_kg: 60, measured_on: "2026-12-02" });
    expect(r.error).not.toBeNull();
  });

  it("anon sees nothing", async () => {
    expect((await anon.from("profiles").select("id")).data ?? []).toEqual([]);
    expect((await anon.from("body_metrics").select("id")).data ?? []).toEqual([]);
    expect((await anon.from("plans").select("id")).data ?? []).toEqual([]);
  });

  describe("Phase 7 tables", () => {
    let workoutA = "";

    beforeAll(async () => {
      const w = await a.from("workout_logs").insert({ user_id: userA, name: "Upper A", performed_on: "2026-12-01" }).select("id").single();
      expect(w.error).toBeNull();
      workoutA = w.data!.id;
      const rows = await Promise.all([
        a.from("workout_exercises").insert({ user_id: userA, workout_log_id: workoutA, position: 1, exercise_slug: "barbell-bench-press", target_sets: 3 }),
        a.from("training_schedule").insert({ user_id: userA, gym_days: [1, 2, 4, 5], cardio_days: { badminton: [6, 7] } }),
        a.from("exercise_prefs").insert({ user_id: userA, exercise_slug: "barbell-bench-press", rest_seconds: 120 }),
        a.from("goal_projections").insert({ user_id: userA, plan_id: planA, projected_on: "2026-12-01", rate_kg_per_week: 0.4, basis: "energy" }),
        a.from("exercises").insert({
          slug: `custom-${randomUUID().slice(0, 8)}`,
          name: "My Lift",
          primary_muscle: "chest",
          equipment: "barbell",
          pattern: "horizontal_push",
          mechanic: "compound",
          level: "beginner",
          user_id: userA,
        }),
      ]);
      for (const r of rows) expect(r.error).toBeNull();
    });

    const TABLES = ["workout_exercises", "training_schedule", "exercise_prefs", "goal_projections"] as const;

    it("A reads their own rows; B and anon read none", async () => {
      for (const t of TABLES) {
        expect((await a.from(t).select("user_id")).data, t).toHaveLength(1);
        expect((await b.from(t).select("user_id")).data, t).toEqual([]);
        expect((await anon.from(t).select("user_id")).data ?? [], t).toEqual([]);
      }
      expect((await b.from("exercises").select("slug").like("slug", "custom-%")).data).toEqual([]);
    });

    it("B can't change or delete A's rows", async () => {
      expect((await b.from("training_schedule").update({ gym_days: [7] }).eq("user_id", userA).select()).data).toEqual([]);
      for (const t of TABLES) await b.from(t).delete().eq("user_id", userA);
      for (const t of TABLES) expect((await admin.from(t).select("user_id").eq("user_id", userA)).data, t).toHaveLength(1);
    });

    it("B can't insert rows for A", async () => {
      expect((await b.from("training_schedule").insert({ user_id: userA, gym_days: [3] })).error).not.toBeNull();
      expect((await b.from("goal_projections").insert({ user_id: userB, plan_id: planA, projected_on: "2026-12-02", rate_kg_per_week: 0.1, basis: "plan" })).error).not.toBeNull();
      expect((await b.from("workout_exercises").insert({ user_id: userB, workout_log_id: workoutA, position: 2, exercise_slug: "pull-up", target_sets: 3 })).error).not.toBeNull();
    });
  });

  describe("Phase 8 tables", () => {
    const KEY = "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM";
    const endpointA = `https://push.example/${randomUUID()}`;

    beforeAll(async () => {
      const rows = await Promise.all([
        a.from("saved_meals").insert({ user_id: userA, name: "My breakfast", items: [{ name: "Oats", quantity: 50, unit: "g" }] }),
        a.from("reminder_settings").insert({ user_id: userA, timezone: "Asia/Kolkata", lunch_at: "13:00" }),
        a.rpc("claim_push_subscription", { p_endpoint: endpointA, p_p256dh: KEY, p_auth: "authsecret123456" }),
      ]);
      for (const r of rows) expect(r.error).toBeNull();
      expect((await admin.from("reminder_log").insert({ user_id: userA, kind: "lunch", local_date: "2026-12-01" })).error).toBeNull();
      expect((await a.from("access_tokens").insert({ user_id: userA, name: "iPhone", token_hash: tokenHash, prefix: "abcdef" })).error).toBeNull();
    });

    it("a Shortcut key writes only to its owner's account, and only through the narrow functions", async () => {
      const today = new Date().toISOString().slice(0, 10);
      expect((await anon.rpc("shortcut_log_weight", { p_token_hash: tokenHash, p_date: today, p_weight_kg: 81.3 })).error).toBeNull();
      const rows = await admin.from("body_metrics").select("user_id, weight_kg").eq("measured_on", today).eq("weight_kg", 81.3);
      expect(rows.data).toEqual([{ user_id: userA, weight_kg: 81.3 }]);
      expect((await b.rpc("shortcut_log_weight", { p_token_hash: tokenHash, p_date: today, p_weight_kg: 50 })).error).not.toBeNull();
      const wrong = createHash("sha256").update("guess").digest("hex");
      expect((await anon.rpc("shortcut_log_weight", { p_token_hash: wrong, p_date: today, p_weight_kg: 50 })).error?.code).toBe("28000");
    });

    const TABLES = ["saved_meals", "reminder_settings", "push_subscriptions", "reminder_log", "access_tokens"] as const;
    const tokenHash = createHash("sha256").update(`fp_${randomUUID()}`).digest("hex");

    it("A reads their own rows; B and anon read none", async () => {
      for (const t of TABLES) {
        expect((await a.from(t).select("user_id")).data, t).toHaveLength(1);
        expect((await b.from(t).select("user_id")).data, t).toEqual([]);
        expect((await anon.from(t).select("user_id")).data ?? [], t).toEqual([]);
      }
    });

    it("B can't change or delete A's rows, and nobody can write the reminder log", async () => {
      expect((await b.from("saved_meals").update({ name: "hacked" }).eq("user_id", userA).select()).data).toEqual([]);
      for (const t of TABLES) await b.from(t).delete().eq("user_id", userA);
      for (const t of TABLES) expect((await admin.from(t).select("user_id").eq("user_id", userA)).data, t).toHaveLength(1);
      expect((await a.from("reminder_log").insert({ user_id: userA, kind: "gym", local_date: "2026-12-01" })).error).not.toBeNull();
    });

    it("B can't insert rows for A, and the job functions aren't callable from the API", async () => {
      expect((await b.from("saved_meals").insert({ user_id: userA, name: "x", items: [{ name: "x" }] })).error).not.toBeNull();
      expect((await b.from("reminder_settings").insert({ user_id: userA, timezone: "UTC" })).error).not.toBeNull();
      expect((await anon.rpc("forget_push_subscriptions", { p_secret: "guess", p_endpoints: [endpointA] })).error).not.toBeNull();
      expect((await admin.from("push_subscriptions").select("id").eq("endpoint", endpointA)).data).toHaveLength(1);
    });
  });

  describe("Water (Phase 11)", () => {
    it("water logs: owner only", async () => {
      expect((await a.from("water_logs").insert({ user_id: userA, logged_on: "2026-12-02", ml: 250 })).error).toBeNull();
      expect((await a.from("water_logs").select("user_id")).data).toHaveLength(1);
      expect((await b.from("water_logs").select("user_id")).data).toEqual([]);
      expect((await anon.from("water_logs").select("user_id")).data ?? []).toEqual([]);
      expect((await b.from("water_logs").insert({ user_id: userA, logged_on: "2026-12-02", ml: 250 })).error).not.toBeNull();
      await b.from("water_logs").delete().eq("user_id", userA);
      expect((await a.from("water_logs").select("user_id")).data).toHaveLength(1);
    });
  });

  describe("Apple Watch pairing (Phase 12)", () => {
    it("hands a separate session to a watch with a one-time code; only the owner sees or signs out the watch", async () => {
      // The phone opens a second session for the watch (as More → Apple Watch does after the password).
      const login = passwords.get(userA)!;
      const phone = createClient<Database>(url!, anonKey!, opts);
      const { data: signIn, error: signInError } = await phone.auth.signInWithPassword(login);
      expect(signInError).toBeNull();
      const claims = (await anon.auth.getClaims(signIn.session!.access_token)).data?.claims as { session_id?: string } | undefined;
      expect(claims?.session_id).toBeTruthy();

      const { encryptPayload, decryptPayload, hashPairingCode, generatePairingCode } = await import("@/lib/watch/pairing");
      const device = await a.from("watch_devices").insert({ user_id: userA, name: "Test watch", session_id: claims!.session_id! }).select("id").single();
      expect(device.error).toBeNull();
      const code = generatePairingCode();
      const pairing = await a.from("watch_pairings").insert({
        user_id: userA,
        device_id: device.data!.id,
        code_hash: hashPairingCode(code),
        payload: await encryptPayload(signIn.session!.refresh_token, code),
        expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
      });
      expect(pairing.error).toBeNull();

      // Nobody else sees the watch or the code row; B can't sign A's watch out.
      expect((await b.from("watch_devices").select("id")).data).toEqual([]);
      expect((await b.from("watch_pairings").select("id")).data).toEqual([]);
      expect((await anon.from("watch_pairings").select("id")).data ?? []).toEqual([]);
      expect((await b.rpc("watch_sign_out", { p_device_id: device.data!.id })).data).toBe(false);

      // The watch claims the code once, decrypts the token and gets its own session.
      const ip = "0".repeat(63) + "1";
      const claimed = (await anon.rpc("watch_claim_pairing", { p_code_hash: hashPairingCode(code), p_ip_hash: ip })).data as { payload: string } | null;
      expect(claimed).not.toBeNull();
      expect((await anon.rpc("watch_claim_pairing", { p_code_hash: hashPairingCode(code), p_ip_hash: ip })).data).toBeNull();
      const refresh = await decryptPayload(claimed!.payload, code);
      const watch = createClient<Database>(url!, anonKey!, opts);
      const { data: watchSession, error: refreshError } = await watch.auth.refreshSession({ refresh_token: refresh! });
      expect(refreshError).toBeNull();
      const asWatch = createClient<Database>(url!, anonKey!, { ...opts, global: { headers: { Authorization: `Bearer ${watchSession.session!.access_token}` } } });
      expect((await asWatch.from("watch_devices").select("name")).data).toEqual([{ name: "Test watch" }]);

      // Signing the watch out ends its session: its refresh token stops working.
      expect((await a.rpc("watch_sign_out", { p_device_id: device.data!.id })).data).toBe(true);
      const after = await createClient<Database>(url!, anonKey!, opts).auth.refreshSession({ refresh_token: watchSession.session!.refresh_token });
      expect(after.error).not.toBeNull();
      // A's own session is untouched.
      expect((await a.from("profiles").select("id")).data).toHaveLength(1);
    });
  });

  describe("Apple Watch Shortcut keys", () => {
    it("a key's sealed session is reachable only through its hash; signing it out ends the session", async () => {
      const phone = createClient<Database>(url!, anonKey!, opts);
      const { data: signIn } = await phone.auth.signInWithPassword(passwords.get(userA)!);
      const sessionId = ((await anon.auth.getClaims(signIn.session!.access_token)).data?.claims as { session_id?: string }).session_id!;
      const { generateShortcutKey, sealTokens, openTokens } = await import("@/lib/watch/shortcutKey");
      const { randomBytes } = await import("node:crypto");
      const secret = randomBytes(32);
      const k = generateShortcutKey();
      const tokens = { accessToken: signIn.session!.access_token, refreshToken: signIn.session!.refresh_token, expiresAt: null };
      const row = await a
        .from("watch_devices")
        .insert({ user_id: userA, name: "Watch Shortcuts", session_id: sessionId, kind: "shortcut", key_hash: k.hash, token_blob: sealTokens(tokens, secret), paired_at: new Date().toISOString() })
        .select("id")
        .single();
      expect(row.error).toBeNull();
      expect((await b.from("watch_devices").select("id")).data).toEqual([]);
      expect((await b.from("watch_devices").update({ name: "x" }).eq("id", row.data!.id).select()).data ?? []).toEqual([]);

      const found = (await anon.rpc("watch_key_session", { p_key_hash: k.hash })).data as { blob: string } | null;
      expect(openTokens(found!.blob, secret)?.refreshToken).toBe(tokens.refreshToken);
      expect((await anon.rpc("watch_key_session", { p_key_hash: "0".repeat(64) })).error).not.toBeNull();
      expect((await a.rpc("watch_key_session", { p_key_hash: k.hash })).error).not.toBeNull(); // signed-in users can't

      expect((await a.rpc("watch_sign_out", { p_device_id: row.data!.id })).data).toBe(true);
      expect((await anon.rpc("watch_key_session", { p_key_hash: k.hash })).error).not.toBeNull();
      const after = await createClient<Database>(url!, anonKey!, opts).auth.refreshSession({ refresh_token: tokens.refreshToken });
      expect(after.error).not.toBeNull();
    });
  });

  describe("Fasting (Phase 13)", () => {
    it("fasting logs: owner only", async () => {
      expect((await a.from("fasting_logs").insert({ user_id: userA, started_at: new Date(Date.now() - 3600_000).toISOString(), goal_hours: 16 })).error).toBeNull();
      expect((await a.from("fasting_logs").select("user_id")).data).toHaveLength(1);
      expect((await b.from("fasting_logs").select("user_id")).data).toEqual([]);
      expect((await anon.from("fasting_logs").select("user_id")).data ?? []).toEqual([]);
      expect((await b.from("fasting_logs").insert({ user_id: userA, started_at: new Date().toISOString(), goal_hours: 16 })).error).not.toBeNull();
      await b.from("fasting_logs").update({ ended_at: new Date().toISOString() }).eq("user_id", userA);
      await b.from("fasting_logs").delete().eq("user_id", userA);
      expect((await a.from("fasting_logs").select("ended_at")).data).toEqual([{ ended_at: null }]);
    });
  });

  describe("Phase 16: rest alerts and Strava connections", () => {
    it("rest alerts and Strava connections are owner only", async () => {
      const due = new Date(Date.now() + 90_000).toISOString();
      expect((await a.from("rest_alerts").upsert({ user_id: userA, due_at: due, created_at: new Date().toISOString() })).error).toBeNull();
      expect((await b.from("rest_alerts").select("user_id")).data).toEqual([]);
      expect((await anon.from("rest_alerts").select("user_id")).data ?? []).toEqual([]);
      expect((await b.from("rest_alerts").insert({ user_id: userA, due_at: due })).error).not.toBeNull();
      expect((await a.from("rest_alerts").delete().eq("user_id", userA)).error).toBeNull();

      const conn = { user_id: userA, athlete_id: 1, token_blob: "x".repeat(40), expires_at: due, scope: "activity:write" };
      expect((await a.from("strava_connections").upsert(conn)).error).toBeNull();
      expect((await b.from("strava_connections").select("user_id")).data).toEqual([]);
      expect((await anon.from("strava_connections").select("user_id")).data ?? []).toEqual([]);
      expect((await b.from("strava_connections").update({ auto_upload: true }).eq("user_id", userA).select("user_id")).data ?? []).toEqual([]);
      expect((await a.from("strava_connections").delete().eq("user_id", userA)).error).toBeNull();
    });
  });

  describe("Hevy parity (Phase 15): workout photos and routine shares", () => {
    it("workout photos and routine share links are owner only; a shared routine reads only through its token", async () => {
      const w = await a
        .from("workout_logs")
        .insert({ user_id: userA, name: "Photo day", performed_on: "2026-12-01", started_at: "2026-12-01T10:00:00Z", finished_at: "2026-12-01T11:00:00Z" })
        .select("id")
        .single();
      expect(w.error).toBeNull();
      expect((await a.from("workout_photos").insert({ user_id: userA, workout_log_id: w.data!.id, storage_path: `${userA}/workouts/p1.jpg` })).error).toBeNull();
      expect((await b.from("workout_photos").select("id")).data).toEqual([]);
      expect((await anon.from("workout_photos").select("id")).data ?? []).toEqual([]);
      expect((await b.from("workout_photos").insert({ user_id: userB, workout_log_id: w.data!.id, storage_path: `${userB}/workouts/x.jpg` })).error).not.toBeNull();

      const r = await a.from("routines").insert({ user_id: userA, name: "Shared push" }).select("id").single();
      expect(r.error).toBeNull();
      const { createHash, randomBytes } = await import("node:crypto");
      const token = randomBytes(16).toString("hex");
      const tokenHash = createHash("sha256").update(token).digest("hex");
      expect((await a.from("routine_shares").insert({ user_id: userA, routine_id: r.data!.id, token_hash: tokenHash })).error).toBeNull();
      expect((await b.from("routine_shares").select("id")).data).toEqual([]);
      expect((await b.from("routine_shares").insert({ user_id: userB, routine_id: r.data!.id, token_hash: "0".repeat(64) })).error).not.toBeNull();
      const shared = (await anon.rpc("shared_routine", { p_token_hash: tokenHash })).data as { name: string } | null;
      expect(shared?.name).toBe("Shared push");
      expect((await anon.rpc("shared_routine", { p_token_hash: "1".repeat(64) })).data).toBeNull();
      expect((await b.from("routines").select("id").eq("id", r.data!.id)).data).toEqual([]);
    });
  });

  describe("Body progress (measurements, photos and their files)", () => {
    const photoPath = () => `${userA}/${randomUUID()}.jpg`;
    let pathA = "";
    // A tiny valid JPEG (1×1 pixel).
    const jpeg = Buffer.from(
      "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==",
      "base64",
    );

    beforeAll(async () => {
      pathA = photoPath();
      expect((await a.from("body_measurements").insert({ user_id: userA, measured_on: "2026-12-01", waist_cm: 88 })).error).toBeNull();
      expect((await a.storage.from("progress-photos").upload(pathA, jpeg, { contentType: "image/jpeg" })).error).toBeNull();
      expect((await a.from("progress_photos").insert({ user_id: userA, taken_on: "2026-12-01", pose: "front", storage_path: pathA, width: 1200, height: 1600 })).error).toBeNull();
    });

    it("measurement and photo rows: owner only", async () => {
      for (const t of ["body_measurements", "progress_photos"] as const) {
        expect((await a.from(t).select("user_id")).data, t).toHaveLength(1);
        expect((await b.from(t).select("user_id")).data, t).toEqual([]);
        expect((await anon.from(t).select("user_id")).data ?? [], t).toEqual([]);
      }
    });

    it("photo files: only the owner can download, sign, upload into or delete from their folder", async () => {
      expect((await a.storage.from("progress-photos").download(pathA)).error).toBeNull();
      expect((await b.storage.from("progress-photos").download(pathA)).error).not.toBeNull();
      expect((await anon.storage.from("progress-photos").download(pathA)).error).not.toBeNull();
      expect((await b.storage.from("progress-photos").createSignedUrl(pathA, 60)).error).not.toBeNull();
      expect((await b.storage.from("progress-photos").upload(photoPath(), jpeg, { contentType: "image/jpeg" })).error).not.toBeNull();
      await b.storage.from("progress-photos").remove([pathA]);
      expect((await a.storage.from("progress-photos").download(pathA)).error).toBeNull();
    });

    it("the bucket refuses files that aren't JPEG/WebP", async () => {
      const r = await a.storage.from("progress-photos").upload(`${userA}/${randomUUID()}.jpg`, Buffer.from("<svg/>"), { contentType: "image/svg+xml" });
      expect(r.error).not.toBeNull();
    });

    afterAll(async () => {
      await admin.storage.from("progress-photos").remove([pathA]);
    });
  });

  describe("Delete my account (real Auth, Storage and cascade)", () => {
    it("removes the login, every row and the photo files of that user only", async () => {
      const { id: userC, client: c } = await makeUser();
      const path = `${userC}/${randomUUID()}.jpg`;
      const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==", "base64");
      expect((await c.from("body_metrics").insert({ user_id: userC, measured_on: "2026-12-01", weight_kg: 70 })).error).toBeNull();
      expect((await c.from("saved_meals").insert({ user_id: userC, name: "M", items: [{ x: 1 }] })).error).toBeNull();
      expect((await c.storage.from("progress-photos").upload(path, jpeg, { contentType: "image/jpeg" })).error).toBeNull();
      expect((await c.from("progress_photos").insert({ user_id: userC, taken_on: "2026-12-01", pose: "front", storage_path: path, width: 400, height: 400 })).error).toBeNull();

      // What the app's deleteAccount action does: files through Storage, then the account.
      expect((await c.storage.from("progress-photos").remove([path])).error).toBeNull();
      expect((await anon.rpc("delete_my_account")).error).not.toBeNull(); // anon can't
      expect((await c.rpc("delete_my_account")).error).toBeNull();

      expect((await admin.auth.admin.getUserById(userC)).data.user).toBeNull();
      for (const t of ["body_metrics", "saved_meals", "progress_photos"] as const) {
        expect((await admin.from(t).select("user_id").eq("user_id", userC)).data, t).toEqual([]);
      }
      expect((await admin.from("profiles").select("id").eq("id", userC)).data).toEqual([]);
      expect((await admin.storage.from("progress-photos").list(userC)).data).toEqual([]);
      expect((await admin.from("body_metrics").select("user_id").eq("user_id", userA)).data!.length).toBeGreaterThan(0);
    });
  });

  describe("Recipes", () => {
    it("owner only, and recipe food entries are allowed", async () => {
      const r = await a.from("recipes").insert({ user_id: userA, name: `Dal ${randomUUID().slice(0, 6)}`, servings: 4, ingredients: [{ name: "Lentils" }] }).select("id").single();
      expect(r.error).toBeNull();
      expect((await b.from("recipes").select("id")).data).toEqual([]);
      expect((await anon.from("recipes").select("id")).data ?? []).toEqual([]);
      await b.from("recipes").delete().eq("id", r.data!.id);
      expect((await admin.from("recipes").select("id").eq("id", r.data!.id)).data).toHaveLength(1);
      const log = await a.from("food_logs").insert({
        user_id: userA, logged_on: "2026-12-02", meal: "dinner", name: "Dal", source: "recipe", source_id: r.data!.id, quantity: 1, unit: "serving",
        unit_kcal: 300, unit_protein: 15, unit_carbs: 40, unit_fat: 8, calories: 300, protein_g: 15, carbs_g: 40, fat_g: 8,
      });
      expect(log.error).toBeNull();
    });
  });

  describe("Units and tracking types (Phase 9)", () => {
    it("units are owner-only; timed and distance sets follow the exercise type and stay private", async () => {
      expect((await a.from("profiles").update({ weight_unit: "lb", distance_unit: "mi" }).eq("id", userA)).error).toBeNull();
      expect((await a.from("profiles").select("weight_unit, distance_unit").eq("id", userA).single()).data).toEqual({ weight_unit: "lb", distance_unit: "mi" });
      await b.from("profiles").update({ weight_unit: "kg" }).eq("id", userA);
      expect((await admin.from("profiles").select("weight_unit").eq("id", userA).single()).data?.weight_unit).toBe("lb");
      expect((await a.from("profiles").update({ weight_unit: "stone" }).eq("id", userA)).error).not.toBeNull();

      const w = await a.from("workout_logs").insert({ user_id: userA, name: "Mixed", performed_on: "2026-12-09", started_at: "2026-12-09T08:00:00Z", finished_at: "2026-12-09T09:00:00Z" }).select("id").single();
      expect(w.error).toBeNull();
      const plank = await a.from("workout_sets").insert({ user_id: userA, workout_log_id: w.data!.id, exercise_slug: "plank", position: 1, set_number: 1, duration_seconds: 60 }).select("id").single();
      expect(plank.error).toBeNull();
      const run = await a.from("workout_sets").insert({ user_id: userA, workout_log_id: w.data!.id, exercise_slug: "treadmill-run", position: 2, set_number: 1, distance_m: 5000, duration_seconds: 1500 });
      expect(run.error).toBeNull();
      const wrong = await a.from("workout_sets").insert({ user_id: userA, workout_log_id: w.data!.id, exercise_slug: "plank", position: 1, set_number: 2, reps: 30 });
      expect(wrong.error).not.toBeNull();
      expect((await b.from("workout_sets").select("id").eq("workout_log_id", w.data!.id)).data).toEqual([]);
      await a.from("workout_logs").delete().eq("id", w.data!.id);
    });
  });
  describe("Routines (Phase 9)", () => {
    it("folders, routines and routine exercises are owner-only; save_routine and workout links respect ownership", async () => {
      const folder = await a.from("routine_folders").insert({ user_id: userA, name: "PPL" }).select("id").single();
      expect(folder.error).toBeNull();
      const saved = await a.rpc("save_routine", {
        p_id: null as unknown as string,
        p_name: "Push",
        p_notes: null as unknown as string,
        p_folder_id: folder.data!.id,
        p_exercises: [{ exercise_slug: "barbell-bench-press", superset_group: null, rest_seconds: 120, notes: "", sets: [{ type: "normal", repMin: 8, repMax: 12 }] }],
      });
      expect(saved.error).toBeNull();
      const routineId = saved.data!;

      for (const t of ["routine_folders", "routines", "routine_exercises"] as const) {
        expect((await b.from(t).select("id")).data).toEqual([]);
        expect((await anon.from(t).select("id")).data ?? []).toEqual([]);
      }
      await b.from("routines").update({ name: "Mine" }).eq("id", routineId);
      await b.from("routines").delete().eq("id", routineId);
      await b.from("routine_folders").delete().eq("id", folder.data!.id);
      expect((await admin.from("routines").select("name").eq("id", routineId).single()).data?.name).toBe("Push");
      expect((await admin.from("routine_folders").select("id").eq("id", folder.data!.id)).data).toHaveLength(1);

      // B can't overwrite A's routine through save_routine, file into A's folder, or log a workout against it.
      const overwrite = await b.rpc("save_routine", {
        p_id: routineId,
        p_name: "Stolen",
        p_notes: null as unknown as string,
        p_folder_id: null as unknown as string,
        p_exercises: [{ exercise_slug: "barbell-back-squat", sets: [{ type: "normal" }] }],
      });
      expect(overwrite.error).not.toBeNull();
      expect((await b.from("routines").insert({ user_id: userB, name: "Sneaky", folder_id: folder.data!.id })).error).not.toBeNull();
      expect((await b.from("workout_logs").insert({ user_id: userB, name: "x", performed_on: "2026-12-09", routine_id: routineId })).error).not.toBeNull();
      expect((await admin.from("routine_exercises").select("exercise_slug").eq("routine_id", routineId)).data).toEqual([{ exercise_slug: "barbell-bench-press" }]);

      // A's own workout may link to it, and keeps existing after the routine is deleted.
      const w = await a.from("workout_logs").insert({ user_id: userA, name: "Push", performed_on: "2026-12-09", routine_id: routineId, finished_at: "2026-12-09T09:00:00Z", started_at: "2026-12-09T08:00:00Z" }).select("id").single();
      expect(w.error).toBeNull();
      expect((await a.from("routines").delete().eq("id", routineId)).error).toBeNull();
      expect((await a.from("workout_logs").select("routine_id").eq("id", w.data!.id).single()).data?.routine_id).toBeNull();
      await a.from("workout_logs").delete().eq("id", w.data!.id);
      await a.from("routine_folders").delete().eq("id", folder.data!.id);
    });
  });

  describe("Editing past workouts (Phase 9)", () => {
    it("only the owner can edit or delete a finished workout and its sets; it can't be reopened", async () => {
      const w = await a
        .from("workout_logs")
        .insert({ user_id: userA, name: "Legs", performed_on: "2026-12-08", started_at: "2026-12-08T08:00:00Z", finished_at: "2026-12-08T09:00:00Z", duration_seconds: 3600 })
        .select("id")
        .single();
      expect(w.error).toBeNull();
      const id = w.data!.id;
      const set = await a
        .from("workout_sets")
        .insert({ user_id: userA, workout_log_id: id, exercise_slug: "barbell-back-squat", position: 1, set_number: 1, weight_kg: 100, reps: 5 })
        .select("id")
        .single();
      expect(set.error).toBeNull();

      // B: no edits, no deletes, no added sets.
      expect((await b.from("workout_logs").update({ name: "Mine" }).eq("id", id).select("id")).data ?? []).toEqual([]);
      expect((await b.from("workout_sets").update({ reps: 1 }).eq("id", set.data!.id).select("id")).data ?? []).toEqual([]);
      expect((await b.from("workout_logs").delete().eq("id", id).select("id")).data ?? []).toEqual([]);
      expect(
        (await b.from("workout_sets").insert({ user_id: userB, workout_log_id: id, exercise_slug: "barbell-back-squat", position: 1, set_number: 2, weight_kg: 1, reps: 1 })).error,
      ).not.toBeNull();
      const after = await admin.from("workout_logs").select("name").eq("id", id).single();
      expect(after.data?.name).toBe("Legs");
      expect((await admin.from("workout_sets").select("reps").eq("workout_log_id", id)).data).toEqual([{ reps: 5 }]);

      // A: edit details and sets; can't reopen it.
      const edited = await a
        .from("workout_logs")
        .update({ name: "Legs (edited)", performed_on: "2026-12-07", started_at: "2026-12-07T18:00:00Z", finished_at: "2026-12-07T19:10:00Z", duration_seconds: 4200 })
        .eq("id", id)
        .select("id");
      expect(edited.error).toBeNull();
      expect(edited.data).toHaveLength(1);
      expect((await a.from("workout_sets").update({ reps: 6 }).eq("id", set.data!.id)).error).toBeNull();
      expect((await a.from("workout_logs").update({ finished_at: null }).eq("id", id)).error).not.toBeNull();

      // A: delete it; the sets go with it.
      expect((await a.from("workout_logs").delete().eq("id", id).not("finished_at", "is", null).select("id")).data).toHaveLength(1);
      expect((await admin.from("workout_sets").select("id").eq("workout_log_id", id)).data).toEqual([]);
    });
  });
});
