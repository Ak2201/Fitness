/**
 * Smoke test: sign up → confirm → onboarding → start a workout → log one set.
 *
 * Runs against the Supabase project in .env.local (a hosted dev project). Hosted Supabase's built-in
 * email only reaches the team's own addresses, so the sign-up step uses the admin API's generateLink
 * (no email is sent) and then opens the confirmation link through the app's real /auth/confirm route.
 * The test user is deleted afterwards. Skips with a reason when Supabase isn't configured.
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

test.afterAll(async () => {
  if (admin && userId) await admin.auth.admin.deleteUser(userId);
});

test("sign up, complete onboarding, log one set", async ({ page }) => {
  // 1. Sign up (admin API stands in for the confirmation email)
  const email = `e2e-${randomUUID()}@example.test`;
  const { data, error } = await admin!.auth.admin.generateLink({ type: "signup", email, password: randomUUID() });
  expect(error).toBeNull();
  userId = data.user!.id;
  const tokenHash = data.properties!.hashed_token;

  // 2. Confirm through the app's own route → lands on onboarding, signed in
  await page.goto(`/auth/confirm?token_hash=${tokenHash}&type=signup&next=/onboarding`);
  await expect(page.getByRole("heading", { level: 1, name: "About you" })).toBeVisible();

  // 3. Onboarding wizard (tap the visible choice cards, as a user would)
  await page.getByLabel("Date of birth").fill("1996-06-15");
  await page.getByText("Male", { exact: true }).click();
  await page.getByLabel("Height").fill("180");
  await page.getByText("Moderately active", { exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Your body now" })).toBeVisible();
  await page.getByLabel("Current weight").fill("80");
  await page.getByRole("button", { name: "Next", exact: true }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Your goal" })).toBeVisible();
  await page.getByText("Lose fat", { exact: true }).click();
  await page.getByLabel("Target weight").fill("72");
  await page.getByLabel("Timeline").fill("16");
  await page.getByRole("button", { name: "Next", exact: true }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Training" })).toBeVisible();
  await page.getByText("Intermediate", { exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Confirm" })).toBeVisible();
  await expect(page.getByText(/kcal/).first()).toBeVisible();
  await page.waitForTimeout(700); // the confirm step ignores taps in its first half second (review guard)
  await page.getByRole("button", { name: "Generate my plan" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Your plan" })).toBeVisible();
  await expect(page.getByText("This is not medical advice.")).toBeVisible();

  // 4. Start a workout from the weekly schedule
  await page.goto("/workout");
  await page.getByRole("link", { name: /Upper A/ }).first().click();
  await page.getByRole("button", { name: "Start workout" }).click();
  await expect(page.getByText("Workout in progress")).toBeVisible();

  // 5. Log one set of the first exercise
  const firstCard = page.locator("section").first();
  const exercise = (await firstCard.getByRole("heading", { level: 2 }).textContent())!.trim();
  await page.getByLabel(`${exercise} set 1 weight in kg`).fill("60");
  await page.getByLabel(`${exercise} set 1 reps`).fill("8");
  await page.getByRole("button", { name: `Save ${exercise} set 1` }).click();
  await expect(page.getByRole("button", { name: `${exercise} set 1 saved` })).toBeVisible();

  // 6. It's really in the database
  const { data: sets } = await admin!.from("workout_sets").select("weight_kg, reps").eq("user_id", userId);
  expect(sets).toEqual([{ weight_kg: 60, reps: 8 }]);
});
