/** Screenshots of the Phase 16 screens and GIF frames of the exercise demos (run only with E2E_SHOTS=<dir>). Seeds a year of workouts for a throwaway user. */
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secret = process.env.SUPABASE_SECRET_KEY ?? "";
const shots = process.env.E2E_SHOTS;
test.skip(!shots || !secret, "screenshots only");
test.setTimeout(900_000);
const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
let userId: string | null = null;
test.afterAll(async () => {
  if (userId) await admin.auth.admin.deleteUser(userId);
});

const DAYS = [
  { name: "Push", ex: [["barbell-bench-press", 70], ["dumbbell-shoulder-press", 22], ["cable-triceps-pushdown", 25]] },
  { name: "Pull", ex: [["barbell-row", 60], ["lat-pulldown", 55], ["dumbbell-curl", 12]] },
  { name: "Legs", ex: [["barbell-back-squat", 90], ["romanian-deadlift", 80], ["leg-press", 150]] },
] as const;

async function seed(uid: string) {
  const { data: slugs } = await admin.from("exercises").select("slug").is("user_id", null);
  const have = new Set((slugs ?? []).map((s) => s.slug));
  const today = new Date();
  for (let i = 0; i < 70; i++) {
    const daysAgo = Math.round(i * 5.1) + 1;
    const d = new Date(today.getTime() - daysAgo * 86400000);
    const date = d.toISOString().slice(0, 10);
    const day = DAYS[i % 3];
    const start = new Date(`${date}T07:00:00Z`);
    const { data: w } = await admin
      .from("workout_logs")
      .insert({ user_id: uid, name: day.name, performed_on: date, started_at: start.toISOString(), finished_at: new Date(start.getTime() + 62 * 60000).toISOString(), duration_seconds: 3720 })
      .select("id")
      .single();
    const sets: Record<string, unknown>[] = [];
    let pos = 1;
    for (const [slug, base] of day.ex) {
      if (!have.has(slug)) continue;
      await admin.from("workout_exercises").insert({ user_id: uid, workout_log_id: w!.id, position: pos, exercise_slug: slug, target_sets: 3, rep_min: 8, rep_max: 12, rest_seconds: 90 });
      const kg = slug === "barbell-back-squat" && i < 20 ? 100 : Math.round((base * (1 + (70 - i) * 0.004)) / 2.5) * 2.5;
      for (let s = 1; s <= 3; s++) sets.push({ user_id: uid, workout_log_id: w!.id, exercise_slug: slug, position: pos, set_number: s, weight_kg: kg, reps: slug === "barbell-back-squat" && i < 20 ? 8 : 10 - s + (i % 2), set_type: "normal" });
      pos++;
    }
    await admin.from("workout_sets").insert(sets);
  }
  await admin.from("body_measurements").insert({ user_id: uid, measured_on: today.toISOString().slice(0, 10), waist_cm: 84, chest_cm: 102, arm_cm: 37, shoulders_cm: 118, forearm_cm: 30, calf_cm: 38 });
}

async function snap(page: Page, name: string, full = true) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${shots}/${name}.png`, fullPage: full });
}
async function step(page: Page, name: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    console.log(`SHOT-FAIL ${name}: ${String(e).split("\n")[0]}`);
    await page.keyboard.press("Escape").catch(() => {});
  }
}

const DEMOS = process.env.SKIP_GIFS ? [] : (process.env.DEMO_LIST ?? "barbell-back-squat,barbell-bench-press,romanian-deadlift,dumbbell-walking-lunge,dumbbell-curl,push-up").split(",");

test("phase 16 screens", async ({ page }) => {
  const email = `e2e-${randomUUID()}@example.test`;
  const { data } = await admin.auth.admin.generateLink({ type: "signup", email, password: randomUUID() });
  userId = data.user!.id;
  await seed(userId);
  await page.goto(`/auth/confirm?token_hash=${data.properties!.hashed_token}&type=signup&next=/workout`);
  await expect(page).toHaveURL(/workout|onboarding/);

  await step(page, "demo page", async () => { await page.goto("/workout/exercises/barbell-back-squat"); await page.waitForTimeout(800); await snap(page, "01-exercise-demo"); });
  await step(page, "library thumbs", async () => { await page.goto("/workout/exercises"); await snap(page, "02-library-thumbnails", false); });
  await step(page, "settings", async () => { await page.goto("/more/workout-settings"); await snap(page, "03-workout-settings"); });
  await step(page, "avoid", async () => { await page.goto("/more/workout-settings/avoid"); await snap(page, "04-exercises-to-avoid"); });
  await step(page, "tokens", async () => { await page.goto("/more/shortcuts"); await snap(page, "05-shortcuts-read-api"); });
  await step(page, "connections", async () => { await page.goto("/more/connections"); await snap(page, "06-connections"); });
  await step(page, "summary", async () => {
    const { data: w } = await admin.from("workout_logs").select("id").eq("user_id", userId!).order("performed_on", { ascending: false }).limit(1).single();
    await admin.from("workout_logs").update({ place: "Iron Temple, Anna Nagar" }).eq("id", w!.id);
    await page.goto(`/workout/history/${w!.id}`);
    await snap(page, "07-summary-place-coach-strava");
  });
  await step(page, "history", async () => { await page.goto("/workout/history"); await snap(page, "08-history-place-filter", false); });
  await step(page, "logger", async () => {
    await admin.from("profiles").update({ workout_settings: { keypad: "app" } }).eq("id", userId!);
    await page.goto("/workout");
    await page.getByRole("button", { name: "Start an empty workout" }).first().click();
    for (const [search, label] of [["Barbell Back Squat", /^B Barbell Back Squat/]] as const) {
      await page.getByRole("button", { name: "Add exercise" }).click();
      await page.getByRole("dialog").getByLabel("Search exercises").fill(search);
      await snap(page, "09-picker-thumbnails", false);
      await page.getByRole("dialog").getByRole("button", { name: label }).first().click();
      await page.getByRole("dialog").getByRole("button", { name: /Add 1 exercise/ }).click();
      await expect(page.getByRole("heading", { name: search })).toBeVisible();
    }
    await page.waitForTimeout(800);
    await snap(page, "10-logger-plateau-hint", false);
    await page.getByLabel(/Barbell Back Squat set 1 weight/).first().click();
    await page.waitForTimeout(500);
    await snap(page, "11-fitplan-keypad", false);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "How to: Barbell Back Squat" }).click();
    await page.waitForTimeout(800);
    await snap(page, "12-how-to-sheet", false);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Finish", exact: true }).click();
    await page.waitForTimeout(600);
    await snap(page, "13-finish-where", false);
    await page.keyboard.press("Escape");
  });
  // GIF frames of the demos (the element only, ~12 fps for 2.5 s).
  for (const slug of DEMOS) {
    await step(page, `gif ${slug}`, async () => {
      await page.goto(`/workout/exercises/${slug}`);
      const demo = page.locator("[role=img][aria-label^='Animated demo']").first();
      await demo.scrollIntoViewIfNeeded();
      await page.waitForTimeout(600);
      for (let f = 0; f < 28; f++) {
        await demo.screenshot({ path: `${shots}/gif-${slug}-${String(f).padStart(2, "0")}.png` });
        await page.waitForTimeout(40);
      }
    });
  }
});
