/**
 * Edit a past workout: log a workout → finish → Edit → change a set and the title → Save → the summary
 * shows the change (and the database has it) → Delete the workout.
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

test("finish a workout, edit a set and the title, see the summary update, then delete it", async ({ page }) => {
  const email = `e2e-${randomUUID()}@example.test`;
  const { data, error } = await admin!.auth.admin.generateLink({ type: "signup", email, password: randomUUID() });
  expect(error).toBeNull();
  userId = data.user!.id;
  await page.goto(`/auth/confirm?token_hash=${data.properties!.hashed_token}&type=signup&next=/workout`);

  // 1. An empty workout with bench press: two sets
  await page.getByRole("button", { name: "Start an empty workout" }).first().click();
  await expect(page.getByRole("button", { name: "Finish", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add exercise" }).click();
  await page.getByRole("dialog").getByLabel("Search exercises").fill("Barbell Bench Press");
  await page.getByRole("dialog").getByRole("button", { name: /^B Barbell Bench Press/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Add 1 exercise" }).click();
  const live = page.locator("section[aria-labelledby^='ex-']:visible");
  await live.getByLabel("Barbell Bench Press set 1 weight in kg").fill("60");
  await live.getByLabel("Barbell Bench Press set 1 reps").fill("8");
  await page.getByRole("button", { name: "Save Barbell Bench Press set 1" }).click();
  await expect(page.getByRole("button", { name: "Barbell Bench Press set 1 saved" })).toBeVisible();
  await live.getByLabel("Barbell Bench Press set 2 reps").fill("6");
  await page.getByRole("button", { name: "Save Barbell Bench Press set 2" }).click();
  await expect(page.getByRole("button", { name: "Barbell Bench Press set 2 saved" })).toBeVisible();

  // 2. Finish → summary
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Finish workout" }).click();
  await expect(page.getByText("Workout complete. Nice work!")).toBeVisible();
  await expect(page.getByText("60 kg × 6")).toBeVisible();
  const { data: log } = await admin!.from("workout_logs").select("id, finished_at").eq("user_id", userId).single();
  expect(log!.finished_at).not.toBeNull();

  // 3. Edit: only the two logged sets are shown; change set 2 to 7 reps and rename the workout
  await page.getByRole("link", { name: "Edit" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Edit workout" })).toBeVisible();
  const editing = page.locator("section[aria-labelledby^='ex-']:visible");
  await expect(editing.getByLabel("Barbell Bench Press set 3 reps")).toHaveCount(0);
  await editing.getByLabel("Barbell Bench Press set 2 reps").fill("7");
  await page.getByLabel("Title").fill("Heavy push");
  if (shots) await page.screenshot({ path: `${shots}/edit-workout.png`, fullPage: true });
  await page.getByRole("button", { name: "Save", exact: true }).click();

  // 4. Back on the summary with the changes; still finished, no open workout created
  await expect(page.getByRole("heading", { level: 1, name: "Heavy push" })).toBeVisible();
  await expect(page.getByText("60 kg × 7")).toBeVisible();
  await expect(page.getByText("60 kg × 6")).toHaveCount(0);
  const { data: after } = await admin!.from("workout_logs").select("name, finished_at").eq("user_id", userId);
  expect(after).toHaveLength(1);
  expect(after![0]).toMatchObject({ name: "Heavy push", finished_at: expect.any(String) });
  const { data: sets } = await admin!.from("workout_sets").select("set_number, reps").eq("workout_log_id", log!.id).order("set_number");
  expect(sets).toEqual([
    { set_number: 1, reps: 8 },
    { set_number: 2, reps: 7 },
  ]);
  if (shots) await page.screenshot({ path: `${shots}/edited-summary.png`, fullPage: true });

  // 5. Delete (with confirmation) → back on Workout, and it's gone
  await page.getByRole("button", { name: "Delete workout" }).click();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expect(page).toHaveURL(/\/workout$/);
  const { data: gone } = await admin!.from("workout_logs").select("id").eq("user_id", userId);
  expect(gone).toEqual([]);
});
