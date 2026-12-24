/**
 * Quick workout (Phase 19) at phone width: open the sheet from the Workout tab, change the choices, shuffle, swap one
 * exercise, add a finisher, start → the logger opens with the server-built list; the workout has no session or routine.
 * The sheet never makes the page scroll sideways.
 *
 * Runs against the Supabase project in .env.local. The test user is deleted afterwards.
 */
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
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

async function expectNoSidewaysScroll(page: Page) {
  const screenWidth = page.viewportSize()!.width;
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width - screenWidth).toBeLessThanOrEqual(1);
}

test("build a quick workout, shuffle and swap, then start it", async ({ page }) => {
  const email = `e2e-${randomUUID()}@example.test`;
  const { data, error } = await admin!.auth.admin.generateLink({ type: "signup", email, password: randomUUID() });
  expect(error).toBeNull();
  userId = data.user!.id;
  await page.goto(`/auth/confirm?token_hash=${data.properties!.hashed_token}&type=signup&next=/workout`);
  await expect(page.getByRole("heading", { name: "Quick start" })).toBeVisible();

  // 1. Open the sheet: a full-body preview for 45 minutes with your equipment
  await page.getByRole("button", { name: "Quick workout" }).click();
  const sheet = page.getByRole("dialog", { name: "Quick workout" });
  await expect(sheet.getByRole("heading", { name: "Quick · Full body · 45 min" })).toBeVisible();
  await expect(sheet.getByText("This is not medical advice.", { exact: false })).toBeVisible();
  await expectNoSidewaysScroll(page);

  // 2. Upper, 30 minutes, with a 10-minute run at the end
  await sheet.getByRole("button", { name: "Upper", exact: true }).click();
  await sheet.getByRole("radio", { name: "30", exact: true }).click();
  await sheet.getByRole("button", { name: "Run", exact: true }).click();
  await expect(sheet.getByRole("heading", { name: "Quick · Upper · 30 min" })).toBeVisible();
  await expect(sheet.getByText("Finisher · 10 min")).toBeVisible();

  // 3. Shuffle changes the list; a swap changes one exercise
  const names = async () => (await sheet.getByRole("listitem").locator("p.truncate").allTextContents()).filter(Boolean);
  const before = await names();
  await sheet.getByRole("button", { name: "Shuffle", exact: true }).click();
  await expect.poll(names).not.toEqual(before);
  const shuffled = await names();
  await sheet.getByRole("button", { name: `Swap ${shuffled[0]}` }).click();
  await expect.poll(async () => (await names())[0]).not.toBe(shuffled[0]);
  const final = await names();
  if (shots) await page.screenshot({ path: `${shots}/quick-workout-sheet.png`, fullPage: true });
  await expectNoSidewaysScroll(page);

  // 4. Start: the logger opens with the same exercises (built again on the server)
  await sheet.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Quick · Upper · 30 min" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Finish", exact: true })).toBeVisible();
  for (const name of final) await expect(page.getByRole("region", { name })).toBeVisible();
  await expectNoSidewaysScroll(page);

  // 5. Not a plan session or routine
  const { data: log } = await admin!.from("workout_logs").select("session_id, routine_id, name").eq("user_id", userId).single();
  expect(log).toEqual({ session_id: null, routine_id: null, name: "Quick · Upper · 30 min" });
});
