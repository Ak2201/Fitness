/** Screenshots of the Phase 15 screens (run only with E2E_SHOTS=<dir>). Seeds a year of workouts for a throwaway user. */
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
      const kg = Math.round((base * (1 + (70 - i) * 0.004)) / 2.5) * 2.5;
      for (let s = 1; s <= 3; s++) sets.push({ user_id: uid, workout_log_id: w!.id, exercise_slug: slug, position: pos, set_number: s, weight_kg: kg, reps: 10 - s + (i % 2), set_type: "normal" });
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

test("phase 15 screens", async ({ page }) => {
  const email = `e2e-${randomUUID()}@example.test`;
  const { data } = await admin.auth.admin.generateLink({ type: "signup", email, password: randomUUID() });
  userId = data.user!.id;
  await seed(userId);
  await page.goto(`/auth/confirm?token_hash=${data.properties!.hashed_token}&type=signup&next=/workout`);
  await expect(page).toHaveURL(/workout|onboarding/);

  await step(page, "settings", async () => { await page.goto("/more/workout-settings"); await snap(page, "01-workout-settings"); });
  await step(page, "exercises", async () => {
    await page.goto("/workout/exercises");
    await snap(page, "02-exercise-library", false);
    await page.getByRole("button", { name: /Create exercise|New exercise/ }).first().click();
    await snap(page, "03-create-exercise", false);
    await page.keyboard.press("Escape");
  });
  await step(page, "stats", async () => {
    await page.goto("/workout/stats");
    await page.getByRole("link", { name: "1 year" }).or(page.getByRole("button", { name: "1 year" })).first().click();
    await snap(page, "04-stats-1-year");
  });
  await step(page, "year review", async () => { await page.goto("/workout/stats/year"); await snap(page, "05-year-in-review"); });
  await step(page, "year calendar", async () => { await page.goto("/workout/history?view=year"); await snap(page, "06-year-calendar"); });
  await step(page, "summary", async () => {
    const { data: w } = await admin.from("workout_logs").select("id").eq("user_id", userId!).order("performed_on", { ascending: false }).limit(1).single();
    await page.goto(`/workout/history/${w!.id}`);
    await snap(page, "07-workout-summary-photos");
    await page.getByRole("button", { name: /^Share/ }).first().click();
    await page.waitForTimeout(1200);
    await snap(page, "08-share-image", false);
    await page.keyboard.press("Escape");
  });
  await step(page, "explore", async () => {
    await page.goto("/workout/routines/explore");
    await snap(page, "09-explore-programs");
    await page.goto("/workout/routines/explore/push-pull-legs-6");
    await snap(page, "10-program-detail");
    await page.getByRole("button", { name: /Save to my routines/ }).first().click();
    await page.waitForTimeout(2500);
  });
  await step(page, "share link", async () => {
    const { data: r } = await admin.from("routines").select("id").eq("user_id", userId!).limit(1).single();
    await page.goto(`/workout/routines/${r!.id}`);
    await page.getByRole("button", { name: "Share link" }).first().click();
    await page.waitForTimeout(1500);
    await snap(page, "11-routine-share-link");
    const link = await page.locator("input").evaluateAll((els) => (els as HTMLInputElement[]).map((e) => e.value).find((v) => v.includes("/r/")) ?? "");
    const m = (link ?? "").match(/\/r\/[A-Za-z0-9_-]+/);
    if (m) {
      const ctx = await page.context().browser()!.newContext({ ...test.info().project.use, storageState: undefined });
      const p2 = await ctx.newPage();
      await p2.goto(new URL(m[0], page.url()).toString());
      await p2.waitForLoadState("networkidle");
      await p2.screenshot({ path: `${shots}/12-shared-routine-public.png`, fullPage: true });
      await ctx.close();
    } else console.log("SHOT-FAIL public link not found");
  });
  await step(page, "logger", async () => {
    await page.goto("/workout");
    await page.getByRole("button", { name: "Start an empty workout" }).first().click();
    for (const [search, label] of [["Barbell Bench Press", /^B Barbell Bench Press/], ["Barbell Row", /^B Barbell Row/]] as const) {
      await page.getByRole("button", { name: "Add exercise" }).click();
      await page.getByRole("dialog").getByLabel("Search exercises").fill(search);
      await page.getByRole("dialog").getByRole("button", { name: label }).first().click();
      await page.getByRole("dialog").getByRole("button", { name: /Add 1 exercise/ }).click();
      await expect(page.getByRole("heading", { name: search })).toBeVisible();
    }
    await snap(page, "13-live-logger", false);
    await page.getByRole("button", { name: "Barbell Bench Press options" }).click();
    await snap(page, "14-exercise-options", false);
    await page.getByRole("button", { name: /Superset with…/ }).click();
    await snap(page, "15-superset-with", false);
    await page.keyboard.press("Escape");
  });
  await step(page, "import", async () => { await page.goto("/more/data/import"); await snap(page, "16-csv-import"); });
  await step(page, "body", async () => { await page.goto("/progress/body"); await snap(page, "17-measurements"); });
});
