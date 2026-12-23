/** Frames of exercise demos for before/after reviews (run only with E2E_SHOTS=<dir>; DEMO_LIST=slug,slug; FRAMES=n). */
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
const shots = process.env.E2E_SHOTS;
const secret = process.env.SUPABASE_SECRET_KEY ?? "";
test.skip(!shots || !secret, "screenshots only");
test.setTimeout(900_000);
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", secret, { auth: { persistSession: false, autoRefreshToken: false } });
let userId: string | null = null;
test.afterAll(async () => {
  if (userId) await admin.auth.admin.deleteUser(userId);
});

const DEMOS = (
  process.env.DEMO_LIST ?? "barbell-back-squat,barbell-bench-press,push-up,plank,pull-up,leg-extension,dumbbell-lateral-raise,dumbbell-curl"
).split(",");
const FRAMES = Number(process.env.FRAMES ?? 28);

test("demo frames", async ({ page }) => {
  const { data } = await admin.auth.admin.generateLink({ type: "signup", email: `e2e-${randomUUID()}@example.test`, password: randomUUID() });
  userId = data.user!.id;
  await page.goto(`/auth/confirm?token_hash=${data.properties!.hashed_token}&type=signup&next=/workout`);
  await expect(page).toHaveURL(/workout|onboarding/);
  const mode = process.env.E2E_DARK ? "dark" : "light";
  await page.goto("/workout/exercises");
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${shots}/thumbs-${mode}.png` });
  for (const slug of DEMOS) {
    await page.goto(`/workout/exercises/${slug}`);
    const demo = page.locator("[role=img][aria-label^='Animated demo']").first();
    await demo.scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    for (let f = 0; f < FRAMES; f++) {
      await demo.screenshot({ path: `${shots}/${mode}-${slug}-${String(f).padStart(2, "0")}.png` });
      await page.waitForTimeout(40);
    }
  }
});
