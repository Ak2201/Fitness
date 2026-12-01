/**
 * Smoke test: sign up → confirm → onboarding (gym + cardio days) → start the next workout → log sets
 * against their targets → finish → repeat the workout and see progressive overload.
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
/** Set E2E_SHOTS to a folder to save screenshots of the main screens. */
const shots = process.env.E2E_SHOTS;

test.afterAll(async () => {
  if (admin && userId) await admin.auth.admin.deleteUser(userId);
});

/** Anything the Content-Security-Policy blocks is a bug: collect it and fail at the end. */
const cspViolations: string[] = [];
test.beforeEach(({ page }) => {
  page.on("console", (msg) => {
    if (msg.type() === "error" && /Content Security Policy/i.test(msg.text())) cspViolations.push(msg.text().slice(0, 200));
  });
});
test.afterEach(() => {
  expect(cspViolations, "Content-Security-Policy blocked something").toEqual([]);
});

test("sign up, onboarding with chosen days, log sets against targets, finish, repeat", async ({ page }) => {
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
  // Gym on Mon, Tue, Thu, Fri (default); badminton only at the weekend.
  await page.getByText("Badminton", { exact: true }).click();
  const badminton = page.getByRole("group", { name: "Badminton days" });
  await badminton.locator("label").filter({ hasText: "Sa" }).click();
  await badminton.locator("label").filter({ hasText: "Su" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Confirm" })).toBeVisible();
  await expect(page.getByText(/kcal/).first()).toBeVisible();
  await page.waitForTimeout(700); // the confirm step ignores taps in its first half second (review guard)
  await page.getByRole("button", { name: "Generate my plan" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Your plan" })).toBeVisible();
  await expect(page.getByText("This is not medical advice.")).toBeVisible();

  const { data: schedule } = await admin!.from("training_schedule").select("gym_days, cardio_days").eq("user_id", userId).single();
  expect(schedule).toEqual({ gym_days: [1, 2, 4, 5], cardio_days: { badminton: [6, 7] } });

  // 4. Start the next session from "Up next" (today, or "train today instead")
  await page.goto("/workout");
  await expect(page.getByRole("heading", { name: "Next 7 days" })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/workout.png`, fullPage: true });
  await page.getByRole("button", { name: /^(Start workout|Train today instead)$/ }).click();
  await expect(page.getByRole("button", { name: "Finish", exact: true })).toBeVisible();

  // 5. First time: type a weight for set 1; set 2 carries the weight and one tap logs its target reps
  const firstCard = page.locator("section[aria-labelledby^='ex-']:visible").first();
  const exercise = (await firstCard.getByRole("heading", { level: 2 }).textContent())!.trim();
  await expect(firstCard.getByText(/First time/)).toBeVisible();
  await page.getByLabel(`${exercise} set 1 weight in kg`).fill("60");
  await page.getByLabel(`${exercise} set 1 reps`).fill("8");
  await page.getByRole("button", { name: `Save ${exercise} set 1` }).click();
  await expect(page.getByRole("button", { name: `${exercise} set 1 saved` })).toBeVisible();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.getByRole("button", { name: `Save ${exercise} set 2` }).click();
  await expect(page.getByRole("button", { name: `${exercise} set 2 saved` })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/logger.png`, fullPage: false });

  // 6. It's really in the database, with the target each set was given
  const { data: sets } = await admin!.from("workout_sets").select("set_number, weight_kg, reps, target_reps, set_type").eq("user_id", userId).order("set_number");
  expect(sets).toHaveLength(2);
  expect(sets![0]).toMatchObject({ set_number: 1, weight_kg: 60, reps: 8, set_type: "normal" });
  expect(sets![1].weight_kg).toBe(60);
  expect(sets![1].reps).toBe(sets![1].target_reps);

  // 6b. No signal: the set is kept on the phone, the page even reloads offline (service worker,
  //     production builds only), and the set uploads by itself when the connection is back.
  const loggerPath = new URL(page.url()).pathname;
  const swReady = await page.evaluate(async (path) => {
    if (!navigator.serviceWorker?.controller) return false;
    for (let i = 0; i < 40; i++) {
      if (await caches.match(path)) return true;
      await new Promise((r) => setTimeout(r, 250));
    }
    return false;
  }, loggerPath);
  await page.context().setOffline(true);
  await page.getByRole("button", { name: `Save ${exercise} set 3` }).click();
  await expect(page.getByRole("button", { name: `${exercise} set 3 saved` })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "saved on this phone" })).toContainText("1 set saved on this phone");
  if (swReady) {
    await page.reload();
    await expect(page.getByRole("button", { name: `${exercise} set 3 saved` })).toBeVisible();
    await expect(page.getByLabel("Saved on this phone, uploads when you have signal")).toBeVisible();
  }
  if (shots) await page.screenshot({ path: `${shots}/logger-offline.png`, fullPage: false });
  await page.context().setOffline(false);
  await expect(page.getByRole("status").filter({ hasText: "saved on this phone" })).toHaveCount(0, { timeout: 30_000 });
  const { data: after } = await admin!.from("workout_sets").select("set_number").eq("user_id", userId).order("set_number");
  expect(after!.map((x) => x.set_number)).toEqual([1, 2, 3]);
  console.log(`offline reload checked: ${swReady}`);

  // 7. Finish → summary
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Finish workout" }).click();
  await expect(page.getByText("Workout complete. Nice work!")).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/summary.png`, fullPage: true });

  // 8. Repeat it: this time the first exercise has a target above last time (progressive overload)
  await page.getByRole("button", { name: "Repeat this workout" }).click();
  await expect(page.getByRole("button", { name: "Finish", exact: true })).toBeVisible();
  const again = page.locator("section[aria-labelledby^='ex-']:visible").first();
  await expect(again.getByText(/(\+1 rep|Same weight).* at 60 kg/)).toBeVisible();
  await expect(again.getByLabel(`${exercise} set 1 weight in kg`)).toHaveValue("60");
  if (shots) await page.screenshot({ path: `${shots}/logger-repeat.png`, fullPage: false });

  // 9. Today shows the goal date; the Training days page shows the saved days
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Goal date" })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/today.png`, fullPage: false });
  await page.goto("/more/schedule");
  await expect(page.getByRole("checkbox", { name: "Thursday" }).first()).toBeChecked();
  if (shots) await page.screenshot({ path: `${shots}/schedule.png`, fullPage: false });
});
