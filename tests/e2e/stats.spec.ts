/**
 * Stats and tools: warm-ups from the working weight → reorder exercises → finish → Statistics and the
 * monthly report count the workout → the exercise page tabs show history and records.
 *
 * Runs against the Supabase project in .env.local. The test user is deleted afterwards.
 */
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secret = process.env.SUPABASE_SECRET_KEY ?? "";
const configured = /^https?:\/\//.test(url) && secret.length > 20 && !secret.startsWith("your-");

test.skip(!configured, "Supabase isn't configured: add the project URL and SUPABASE_SECRET_KEY to .env.local");

const admin = configured ? createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
let userId: string | null = null;
const shots = process.env.E2E_SHOTS;

test.afterAll(async () => {
  if (admin && userId) await admin.auth.admin.deleteUser(userId);
});

test("warm-ups, reorder, then statistics, monthly report and exercise tabs", async ({ page }) => {
  const email = `e2e-${randomUUID()}@example.test`;
  const { data, error } = await admin!.auth.admin.generateLink({ type: "signup", email, password: randomUUID() });
  expect(error).toBeNull();
  userId = data.user!.id;
  await page.goto(`/auth/confirm?token_hash=${data.properties!.hashed_token}&type=signup&next=/workout`);

  await page.getByRole("button", { name: "Start an empty workout" }).first().click();
  await expect(page.getByRole("button", { name: "Finish", exact: true })).toBeVisible();
  for (const [search, label] of [
    ["Barbell Bench Press", /^B Barbell Bench Press/],
    ["Barbell Back Squat", /^B Barbell Back Squat/],
  ] as const) {
    await page.getByRole("button", { name: "Add exercise" }).click();
    await page.getByRole("dialog").getByLabel("Search exercises").fill(search);
    await page.getByRole("dialog").getByRole("button", { name: label }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: "Add 1 exercise" }).click();
    await expect(page.getByRole("heading", { name: search })).toBeVisible();
  }
  const live = page.locator("section[aria-labelledby^='ex-']:visible");

  // Warm-ups for a 100 kg bench: bar, 40, 60, 80 kg go in front of the working sets.
  await live.getByLabel("Barbell Bench Press set 1 weight in kg").fill("100");
  await page.getByRole("button", { name: "Add warm-up sets for Barbell Bench Press" }).click();
  await page.getByRole("dialog", { name: "Warm-up sets" }).getByRole("button", { name: "Add warm-up sets" }).click();
  await expect(page.getByRole("button", { name: /Barbell Bench Press set W: Warm-up/ })).toHaveCount(4);
  await page.getByRole("button", { name: "Save Barbell Bench Press set W" }).first().click();
  await expect(page.getByRole("button", { name: "Barbell Bench Press set W saved" })).toBeVisible();
  await live.getByLabel("Barbell Bench Press set 1 reps").fill("5");
  await page.getByRole("button", { name: "Save Barbell Bench Press set 1" }).click();
  await expect(page.getByRole("button", { name: "Barbell Bench Press set 1 saved" })).toBeVisible();
  const { data: sets } = await admin!.from("workout_sets").select("set_number, set_type, weight_kg").eq("user_id", userId).order("set_number");
  expect(sets!.map((s) => [s.set_number, s.set_type, Number(s.weight_kg)])).toEqual([
    [1, "warmup", 20],
    [5, "normal", 100],
  ]);

  // Reorder: squat first.
  await page.getByRole("button", { name: "Barbell Bench Press options" }).click();
  await page.getByRole("button", { name: /Reorder exercises/ }).click();
  const sheet = page.getByRole("dialog", { name: "Reorder exercises" });
  await sheet.getByRole("button", { name: "Move Barbell Back Squat up" }).click();
  await sheet.getByRole("button", { name: "Save order" }).click();
  await expect(sheet).toBeHidden();
  await expect(live.first().getByRole("heading")).toHaveText(/Barbell Back Squat/);

  await live.getByLabel("Barbell Back Squat set 1 weight in kg").fill("80");
  await live.getByLabel("Barbell Back Squat set 1 reps").fill("5");
  await page.getByRole("button", { name: "Save Barbell Back Squat set 1" }).click();
  await expect(page.getByRole("button", { name: "Barbell Back Squat set 1 saved" })).toBeVisible();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Finish workout" }).click();
  await expect(page.getByText("Workout complete. Nice work!")).toBeVisible();

  // Statistics: one workout, two working sets (the warm-up doesn't count); chest leads the split with quads.
  await page.goto("/workout/stats");
  await expect(page.getByRole("heading", { level: 1, name: "Statistics" })).toBeVisible();
  const tiles = page.locator("dl").first();
  await expect(tiles.getByText("Workouts").locator("..")).toContainText("1");
  await expect(tiles.getByText("Sets").locator("..")).toContainText("2");
  await expect(page.getByRole("list", { name: "Sets per muscle" })).toContainText("Chest");
  await expect(page.getByRole("list", { name: "Sets per muscle" })).toContainText("Quads");
  await expect(page.getByText(/1 week in a row/)).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/stats.png`, fullPage: true });

  await page.getByRole("link", { name: "Monthly report" }).click();
  await expect(page.getByRole("heading", { name: "Top exercises" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Barbell Bench Press/ })).toBeVisible();

  // Exercise page tabs.
  await page.goto("/workout/exercises/barbell-bench-press");
  await page.getByRole("tab", { name: "History" }).click();
  await expect(page.getByRole("tabpanel")).toContainText("100 kg × 5");
  await expect(page.getByRole("tabpanel")).toContainText("20 kg × 10");
  await page.getByRole("tab", { name: "Records" }).click();
  await expect(page.getByRole("tabpanel")).toContainText("Heaviest weight");
  await expect(page.getByRole("table")).toContainText("100 kg");
  if (shots) await page.screenshot({ path: `${shots}/exercise-records.png`, fullPage: true });
});
