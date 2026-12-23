/** Screenshots of the Phase 17 screens plus GIF frames (run only with E2E_SHOTS=<dir>). Throwaway user, deleted afterwards. */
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
  if (userId) {
    const { data } = await admin.storage.from("progress-photos").list(`${userId}/exercises`);
    if (data?.length) await admin.storage.from("progress-photos").remove(data.map((f) => `${userId}/exercises/${f.name}`));
    await admin.auth.admin.deleteUser(userId);
  }
});

const PLACES = ["Iron Temple, Anna Nagar", "Home gym", "Hotel gym, Goa"];

async function seed(uid: string) {
  const today = Date.now();
  for (let i = 0; i < 45; i++) {
    const date = new Date(today - (i * 4 + 1) * 86400000).toISOString().slice(0, 10);
    const start = new Date(`${date}T07:00:00Z`);
    const place = i % 5 === 4 ? PLACES[1 + (i % 2)] : PLACES[0];
    const { data: w } = await admin
      .from("workout_logs")
      .insert({ user_id: uid, name: i % 2 ? "Core" : "Push", performed_on: date, started_at: start.toISOString(), finished_at: new Date(start.getTime() + 50 * 60000).toISOString(), duration_seconds: 3000, place })
      .select("id")
      .single();
    // Plank held at the same time for 6 weeks → plateau hint for a timed exercise.
    if (i < 12) {
      await admin.from("workout_exercises").insert({ user_id: uid, workout_log_id: w!.id, position: 1, exercise_slug: "plank", target_sets: 3, rest_seconds: 60 });
      await admin.from("workout_sets").insert([1, 2, 3].map((s) => ({ user_id: uid, workout_log_id: w!.id, exercise_slug: "plank", position: 1, set_number: s, duration_seconds: 60, set_type: "normal" })));
    }
  }
}

async function snap(page: Page, name: string, full = true) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" }).catch(() => {});
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${shots}/${name}.png`, fullPage: full });
}
/** ~frames of the viewport for a flow GIF. */
async function frames(page: Page, name: string, n = 6, gap = 150) {
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" }).catch(() => {});
  for (let f = 0; f < n; f++) {
    await page.screenshot({ path: `${shots}/flow-${name}-${String(Date.now())}.png` });
    await page.waitForTimeout(gap);
  }
}
async function step(page: Page, name: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    console.log(`SHOT-FAIL ${name}: ${String(e).split("\n")[0]}`);
    await page.keyboard.press("Escape").catch(() => {});
  }
}

const DEMOS = (process.env.DEMO_LIST ?? "barbell-back-squat,decline-crunch,pallof-press,pigeon-stretch,hip-abduction-machine").split(",").filter(Boolean);

test("phase 17 screens", async ({ page }) => {
  const email = `e2e-${randomUUID()}@example.test`;
  const { data } = await admin.auth.admin.generateLink({ type: "signup", email, password: randomUUID() });
  userId = data.user!.id;
  await seed(userId);
  await page.goto(`/auth/confirm?token_hash=${data.properties!.hashed_token}&type=signup&next=/workout`);
  await expect(page).toHaveURL(/workout|onboarding/);
  page.setDefaultTimeout(20_000);

  await step(page, "health shortcut", async () => {
    await page.goto("/more/shortcuts");
    await page.waitForLoadState("networkidle");
    await page.getByText("Sync Apple Watch & Health automatically").click();
    const link = page.getByRole("link", { name: "Add the ready-made Shortcut" });
    await link.evaluate((el) => el.closest("li")!.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(600);
    await snap(page, "01-health-shortcut", false);
  });

  await step(page, "history where", async () => {
    await page.goto("/workout/history");
    await frames(page, "where", 3, 200);
    await page.getByRole("group", { name: "Filter by place" }).getByRole("button", { name: PLACES[0] }).click();
    await expect(page.getByRole("status")).toContainText(PLACES[0]);
    await frames(page, "where", 4, 200);
    await snap(page, "02-history-where-filter", false);
    await page.getByRole("button", { name: "Show more" }).scrollIntoViewIfNeeded();
    await frames(page, "where", 3, 200);
    await page.getByRole("button", { name: "Show more" }).click();
    await page.waitForTimeout(800);
    await frames(page, "where", 4, 200);
    await snap(page, "03-history-show-more", false);
  });

  await step(page, "logger", async () => {
    await page.goto("/workout");
    await page.getByRole("button", { name: "Start an empty workout" }).first().click();
    await page.getByRole("button", { name: "Add exercise" }).click();
    const dlg = page.getByRole("dialog");
    // Create a custom exercise with a picture, in the create sheet.
    await dlg.getByLabel("Search exercises").fill("Landmine twist");
    await dlg.getByRole("button", { name: "Create a custom exercise" }).click();
    await page.waitForTimeout(400);
    await frames(page, "custom", 3, 200);
    const name = dlg.getByLabel(/Name/).first();
    if (!(await name.inputValue())) await name.fill("Landmine twist");
    await dlg.locator("input[type=file]").setInputFiles("public/icons/icon-512.png");
    await page.waitForTimeout(800);
    await dlg.getByText("Picture", { exact: true }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await frames(page, "custom", 4, 200);
    await snap(page, "04-create-with-picture", false);
    await dlg.getByRole("button", { name: /^Create/ }).last().click();
    await expect(page.getByRole("heading", { name: "Landmine twist" })).toBeVisible();
    await page.waitForTimeout(800);
    await page.getByRole("button", { name: "Add exercise" }).click();
    // Plank: timed-exercise plateau hint.
    await dlg.getByLabel("Search exercises").fill("Plank");
    await dlg.getByRole("button", { name: /Plank/ }).first().click();
    await dlg.getByRole("button", { name: /Add 1 exercise/ }).click();
    await expect(page.getByRole("heading", { name: "Plank" })).toBeVisible();
    await page.waitForTimeout(1200);
    await snap(page, "06-plateau-hint-timed", false);
    await page.goto("/workout/exercises");
    await page.getByLabel("Search exercises").fill("Landmine");
    await page.waitForTimeout(1500);
    await frames(page, "custom", 4, 200);
    await snap(page, "05-library-own-picture", false);
  });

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
