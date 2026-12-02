/**
 * Routines: create a routine (warm-up + working sets) → start it → log sets, add a set → finish →
 * "Update routine" → the routine now has the extra set; then "Save as routine" from the summary.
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

test("create a routine, start it, finish with changes, update the routine, save as routine", async ({ page }) => {
  const email = `e2e-${randomUUID()}@example.test`;
  const { data, error } = await admin!.auth.admin.generateLink({ type: "signup", email, password: randomUUID() });
  expect(error).toBeNull();
  userId = data.user!.id;
  await page.goto(`/auth/confirm?token_hash=${data.properties!.hashed_token}&type=signup&next=/workout`);
  await expect(page.getByRole("heading", { name: "Routines" })).toBeVisible();

  // 1. New routine: bench press with a warm-up and two working sets (8-12, no weight: progression decides)
  await page.getByRole("link", { name: "New routine" }).click();
  await page.getByLabel("Routine name").fill("E2E Push");
  await page.getByRole("button", { name: "Add exercise" }).click();
  await page.getByRole("dialog").getByLabel("Search exercises").fill("Barbell Bench Press");
  await page.getByRole("dialog").getByRole("button", { name: /^B Barbell Bench Press/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Add 1 exercise" }).click();
  const bench = page.getByRole("region", { name: "Barbell Bench Press" });
  await expect(bench.getByLabel("Barbell Bench Press set 3 reps")).toHaveValue("8-12");
  await bench.getByLabel("Barbell Bench Press set 1 type").selectOption("warmup");
  await bench.getByLabel("Barbell Bench Press set W weight in kg").fill("40");
  await bench.getByLabel("Barbell Bench Press set W reps").fill("10");
  await bench.getByLabel("Barbell Bench Press rest timer").selectOption("120");
  if (shots) await page.screenshot({ path: `${shots}/routine-editor.png`, fullPage: true });
  await page.getByRole("button", { name: "Save routine" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "E2E Push" })).toBeVisible();
  await expect(page.getByText("1 exercise · 3 sets")).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/routine.png`, fullPage: true });

  // 2. It's listed under Workout → Routines with its counts
  await page.goto("/workout");
  await expect(page.getByRole("link", { name: /E2E Push.*Barbell Bench Press.*1 exercise · 3 sets/ })).toBeVisible();

  // 3. Start it: the warm-up comes first with the routine's values; working sets ask for a weight (first time)
  await page.getByRole("button", { name: "Start E2E Push" }).click();
  await expect(page.getByRole("button", { name: "Finish", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "E2E Push" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Barbell Bench Press set W: Warm-up/ })).toBeVisible();
  await expect(page.getByLabel("Barbell Bench Press set W weight in kg")).toHaveValue("40");
  await page.getByRole("button", { name: "Save Barbell Bench Press set W" }).click();
  await expect(page.getByRole("button", { name: "Barbell Bench Press set W saved" })).toBeVisible();
  await page.getByLabel("Barbell Bench Press set 1 weight in kg").fill("60");
  await page.getByLabel("Barbell Bench Press set 1 reps").fill("10");
  await page.getByRole("button", { name: "Save Barbell Bench Press set 1" }).click();
  await expect(page.getByRole("button", { name: "Barbell Bench Press set 1 saved" })).toBeVisible();
  await page.getByRole("button", { name: "Save Barbell Bench Press set 2" }).click();
  await expect(page.getByRole("button", { name: "Barbell Bench Press set 2 saved" })).toBeVisible();
  // One more set than the routine has
  await page.getByRole("button", { name: /Add set/ }).first().click();
  await page.getByRole("button", { name: "Save Barbell Bench Press set 3" }).click();
  await expect(page.getByRole("button", { name: "Barbell Bench Press set 3 saved" })).toBeVisible();

  const { data: log } = await admin!.from("workout_logs").select("id, routine_id").eq("user_id", userId).single();
  expect(log!.routine_id).not.toBeNull();

  // 4. Finish → offered "Update routine" because a set was added
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Finish workout" }).click();
  await expect(page.getByText("Workout complete. Nice work!")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Update .E2E Push.\?/ })).toBeVisible();
  await expect(page.getByText("Barbell Bench Press: 3 → 4 sets")).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/routine-update.png`, fullPage: true });
  await page.getByRole("button", { name: "Update routine" }).click();
  await expect(page.getByRole("status").filter({ hasText: "now matches this workout" })).toBeVisible();
  const { data: rex } = await admin!.from("routine_exercises").select("sets").eq("routine_id", log!.routine_id!).single();
  expect(rex!.sets).toEqual([
    { type: "warmup", weightKg: 40, reps: 10 },
    { type: "normal", repMin: 8, repMax: 12 },
    { type: "normal", repMin: 8, repMax: 12 },
    { type: "normal", repMin: 8, repMax: 12 },
  ]);

  // 5. Save as routine (a second routine from the same workout)
  await page.getByRole("button", { name: "Save as routine" }).click();
  await page.getByRole("dialog").getByLabel("Routine name").fill("E2E Push copy");
  await page.getByRole("dialog").getByRole("button", { name: "Save routine" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "E2E Push copy" })).toBeVisible();
  await expect(page.getByText("1 exercise · 4 sets")).toBeVisible();

  // 6. Start the routine again: progression now has history (+1 rep at 60 kg)
  await page.getByRole("button", { name: "Start routine" }).click();
  await expect(page.getByRole("button", { name: "Finish", exact: true })).toBeVisible();
  // (Next keeps the previous page in the DOM, hidden: look at the visible one.)
  const again = page.locator("section[aria-labelledby^='ex-']:visible");
  await expect(again.getByLabel("Barbell Bench Press set 1 weight in kg")).toHaveValue("60");
  await expect(again.getByText(/\+1 rep|Same weight/)).toBeVisible();
});
