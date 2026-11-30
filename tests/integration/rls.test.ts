/**
 * RLS isolation: user B must not be able to read, change, or delete user A's rows,
 * and signed-out (anon) requests must see nothing.
 *
 * Runs against the Supabase project in .env.local (hosted dev project). Creates two throwaway users
 * via the admin API (no emails sent) and deletes them afterwards.
 * Skips (with a message) when Supabase isn't configured/reachable so `npm run test:db` never hangs.
 */
import { randomUUID } from "node:crypto";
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

  async function makeUser(): Promise<{ id: string; client: Client }> {
    const email = `rls-${randomUUID()}@example.test`;
    const password = randomUUID();
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error || !data.user) throw error ?? new Error("createUser failed");
    const client = createClient<Database>(url!, anonKey!, opts);
    const { error: signInError } = await client.auth.signInWithPassword({ email, password });
    if (signInError) throw signInError;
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
});
