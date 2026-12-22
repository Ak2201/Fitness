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
  const password = randomUUID();
  const { data, error } = await admin!.auth.admin.generateLink({ type: "signup", email, password });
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
  await expect(page.getByRole("heading", { name: "Quick start" })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/workout.png`, fullPage: true });
  // The week ahead sits folded under the routines.
  await page.getByText("Schedule & history").click();
  await expect(page.getByRole("heading", { name: "Next 7 days" })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/workout-schedule.png`, fullPage: true });
  await page.getByRole("button", { name: /^(Start workout|Train today instead)$/ }).click();
  await expect(page.getByRole("button", { name: "Finish", exact: true })).toBeVisible();

  // 5. First time: type a weight for set 1; set 2 carries the weight and one tap logs its target reps
  // (the first exercise measured by weight and reps: bodyweight and timed ones have no weight column)
  const firstCard = page
    .locator("section[aria-labelledby^='ex-']:visible")
    .filter({ has: page.getByLabel(/ set 1 weight in kg$/) })
    .first();
  const exercise = (await firstCard.getByRole("heading", { level: 2 }).textContent())!.trim();
  const cardId = await firstCard.getAttribute("aria-labelledby");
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
  const again = page.locator(`section[aria-labelledby="${cardId}"]:visible`);
  await expect(again.getByText(/(\+1 rep|Same weight).* at 60 kg/)).toBeVisible();
  await expect(again.getByLabel(`${exercise} set 1 weight in kg`)).toHaveValue("60");
  if (shots) await page.screenshot({ path: `${shots}/logger-repeat.png`, fullPage: false });

  // 8b. Units: switch to pounds; the same stored 60 kg shows as 132.25 lb, and a typed 135 lb is stored as kg
  const repeatPath = new URL(page.url()).pathname;
  await page.goto("/more/units");
  await page.getByRole("radio", { name: "Pounds (lb)" }).click();
  await page.getByRole("button", { name: "Save units" }).click();
  await expect(page.getByText(/Saved\. Workout screens now use these units/)).toBeVisible();
  await page.goto(repeatPath);
  await expect(again.getByLabel(`${exercise} set 1 weight in lb`)).toHaveValue("132.25");
  await again.getByLabel(`${exercise} set 1 weight in lb`).fill("135");
  await page.getByRole("button", { name: `Save ${exercise} set 1` }).click();
  await expect(page.getByRole("button", { name: `${exercise} set 1 saved` })).toBeVisible();
  await expect
    .poll(async () => (await admin!.from("workout_sets").select("weight_kg").eq("user_id", userId).eq("set_number", 1).order("created_at", { ascending: false }).limit(1).single()).data?.weight_kg)
    .toBe(61.23);
  if (shots) await page.screenshot({ path: `${shots}/logger-lb.png`, fullPage: false });

  // 9. Today shows the goal date; the Training days page shows the saved days
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Goal date" })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/today.png`, fullPage: false });
  await page.goto("/more/schedule");
  await expect(page.getByRole("checkbox", { name: "Thursday" }).first()).toBeChecked();
  if (shots) await page.screenshot({ path: `${shots}/schedule.png`, fullPage: false });

  // 10. Food: log yesterday, copy yesterday into an empty today, save it as a meal, log the saved meal
  const yesterday = await page.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toLocaleDateString("en-CA");
  });
  await page.goto(`/food/add?meal=breakfast&date=${yesterday}`);
  await page.getByRole("button", { name: "Quick add" }).click();
  await page.getByLabel(/^Name/).fill("Toast");
  await page.getByLabel("Calories").fill("250");
  await page.getByRole("button", { name: "Add to Breakfast" }).click();
  await expect(page.locator("section:visible", { hasText: "Breakfast" }).getByText("Toast")).toBeVisible();

  await page.goto("/food");
  await page.getByRole("button", { name: "Copy yesterday" }).click();
  const breakfast = page.locator("section[aria-labelledby='meal-breakfast']:visible");
  await expect(breakfast.getByText("Toast")).toBeVisible();
  await page.getByRole("button", { name: "More for Breakfast" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Save as a meal" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Save 1 item" }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText('Saved "My breakfast"');
  await page.keyboard.press("Escape");

  await page.goto("/food/add?meal=lunch");
  await page.getByRole("tab", { name: "Meals" }).click();
  await page.getByRole("button", { name: "Log My breakfast" }).click();
  await expect(page.locator("section[aria-labelledby='meal-lunch']:visible").getByText("Toast")).toBeVisible();

  // Built-in Indian foods come first in search: two rotis to lunch; then a glass of water.
  await page.goto("/food/add?meal=lunch");
  await page.getByLabel("Search foods").fill("chapati");
  await page.getByRole("button", { name: /Roti \(chapati\)/ }).first().click();
  await expect(page.getByRole("radio", { name: "1 roti (40 g)" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "2", exact: true }).click();
  await page.getByRole("button", { name: "Add to Lunch" }).click();
  const lunch = page.locator("section[aria-labelledby='meal-lunch']:visible");
  await expect(lunch.getByText("Roti (chapati)")).toBeVisible();
  await lunch.getByText("Roti (chapati)").click();
  await expect(page.getByRole("dialog").getByText("Fibre")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Add a glass/ }).click();
  await expect(page.getByText("250 ml of 2.5 L")).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/food.png`, fullPage: true });
  const { count: foodRows } = await admin!.from("food_logs").select("id", { count: "exact", head: true }).eq("user_id", userId);
  expect(foodRows).toBe(4);
  const { data: rotiRow } = await admin!.from("food_logs").select("source, meal, quantity, calories, unit_fiber_g").eq("user_id", userId!).eq("source", "builtin").single();
  expect(rotiRow).toMatchObject({ source: "builtin", meal: "lunch", quantity: 2 });
  expect(Number(rotiRow!.calories)).toBeCloseTo(237.6, 0);
  // The glass shows at once (optimistic); wait for the save itself.
  await expect.poll(async () => (await admin!.from("water_logs").select("id", { count: "exact", head: true }).eq("user_id", userId!)).count).toBe(1);

  // 11. Reminder times save (notifications themselves need a real phone and the deployed site)
  await page.goto("/more/reminders");
  await page.getByRole("checkbox", { name: /^Lunch/ }).check();
  await page.getByRole("button", { name: "Save times" }).click();
  await expect(page.getByRole("status")).toContainText("Reminder times saved");
  const { data: rs } = await admin!.from("reminder_settings").select("lunch_at, timezone").eq("user_id", userId).single();
  expect(rs!.lunch_at).toBe("13:30:00");
  if (shots) await page.screenshot({ path: `${shots}/reminders.png`, fullPage: false });

  // 12. iPhone Shortcuts: make a key on the page, then call the API exactly as a Shortcut would
  await page.goto("/more/shortcuts");
  await page.getByRole("button", { name: "Make a key" }).click();
  const key = (await page.getByLabel("New key", { exact: true }).textContent())!.trim();
  expect(key).toMatch(/^fp_[A-Za-z0-9_-]{43}$/);
  if (shots) await page.screenshot({ path: `${shots}/shortcuts.png`, fullPage: false });
  const res = await page.request.post("/api/shortcuts/weight", {
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    data: { weightKg: "77,8" },
  });
  expect(res.status()).toBe(200);
  expect((await res.json()).message).toBe("Logged 77.8 kg.");
  const bad = await page.request.post("/api/shortcuts/weight", { headers: { Authorization: "Bearer fp_" + "x".repeat(43) }, data: { weightKg: 70 } });
  expect(bad.status()).toBe(401);
  const { data: w } = await admin!.from("body_metrics").select("weight_kg").eq("user_id", userId).eq("weight_kg", 77.8);
  expect(w).toHaveLength(1);
  // Apple Watch / Health sync: energy, steps and a Watch workout, sent twice (no duplicates), shown on Activity
  const start = new Date(Date.now() - 2 * 3600_000).toISOString().replace(/\.\d{3}Z$/, "Z");
  const sync = { activeKcal: 612, steps: "9812", workouts: [{ type: "Badminton", start, minutes: "45 min", kcal: 380 }] };
  for (let i = 0; i < 2; i++) {
    const hs = await page.request.post("/api/shortcuts/health", { headers: { Authorization: `Bearer ${key}` }, data: sync });
    expect(hs.status()).toBe(200);
    expect((await hs.json()).message).toContain(i === 0 ? "1 new workout" : "0 new workouts");
  }
  await page.goto("/activity");
  const card = page.locator("section[aria-labelledby='health-sync']");
  await expect(card.getByText("9,812")).toBeVisible();
  await expect(card.getByText(/Last synced/)).toBeVisible();
  await expect(page.locator("li", { hasText: "Badminton" })).toHaveCount(1);
  await page.goto("/more/shortcuts");
  // Revoking the key stops it immediately
  await page.reload();
  await page.getByRole("button", { name: "Revoke iPhone" }).click();
  await page.getByRole("button", { name: "Revoke", exact: true }).click();
  await expect(page.getByRole("button", { name: "Revoke iPhone" })).toHaveCount(0);
  const revoked = await page.request.post("/api/shortcuts/weight", { headers: { Authorization: `Bearer ${key}` }, data: { weightKg: 70 } });
  expect(revoked.status()).toBe(401);

  // 12b. Apple Watch: confirm the password on the phone, get a code, then use the API exactly as the watch does
  await page.goto("/more/watch");
  await page.locator("section[aria-labelledby='pair-h']").getByLabel("Your password").fill(password);
  await page.getByRole("button", { name: "Get pairing code" }).click();
  const codeText = page.getByLabel(/^Pairing code/);
  await expect(codeText).toBeVisible();
  const code = (await codeText.textContent())!.trim();
  expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  if (shots) await page.screenshot({ path: `${shots}/watch-code.png`, fullPage: false });
  const paired = await page.request.post("/api/watch/pair", { data: { code: code.toLowerCase().replace("-", " "), deviceName: "E2E watch" } });
  expect(paired.status()).toBe(200);
  const tokens = await paired.json();
  expect((await page.request.post("/api/watch/pair", { data: { code } })).status()).toBe(400); // single use
  await expect(page.getByRole("status").filter({ hasText: "Paired" })).toBeVisible({ timeout: 15_000 });
  const asWatch = { Authorization: `Bearer ${tokens.accessToken}`, "X-Time-Zone": "Asia/Kolkata" };
  const home = await (await page.request.get("/api/watch/home", { headers: asWatch })).json();
  expect(home.open?.id).toBeTruthy(); // the repeated workout from step 8 is still open
  const watched = await (await page.request.get(`/api/watch/workouts/${home.open.id}`, { headers: asWatch })).json();
  const first = watched.exercises[0];
  const firstSet = first.sets.find((s: { setType: string }) => s.setType !== "warmup");
  expect(firstSet.target?.reps).toBeGreaterThan(0);
  const put = await page.request.put(`/api/watch/workouts/${home.open.id}/sets`, {
    headers: asWatch,
    data: { exerciseSlug: first.slug, position: first.position, setNumber: firstSet.setNumber, weightKg: firstSet.target.weightKg ?? 20, reps: firstSet.target.reps, rpe: null, setType: "normal" },
  });
  expect(put.status()).toBe(200);
  const { data: watchSet } = await admin!.from("workout_sets").select("reps, target_reps").eq("workout_log_id", home.open.id).eq("exercise_slug", first.slug).eq("set_number", firstSet.setNumber).single();
  expect(watchSet).toEqual({ reps: firstSet.target.reps, target_reps: firstSet.target.reps });
  const resumed = await (await page.request.post("/api/watch/workouts", { headers: asWatch, data: { kind: "empty" } })).json();
  expect(resumed).toEqual({ id: home.open.id, resumed: true });
  // Signing the watch out stops it at once, and its refresh token no longer works
  await page.reload();
  await page.getByRole("button", { name: "Sign out E2E watch" }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByText("No watches paired or Shortcut keys yet.")).toBeVisible();
  const signedOut = await page.request.get("/api/watch/home", { headers: asWatch });
  expect(signedOut.status()).toBe(401);
  expect((await signedOut.json()).signedOut).toBe(true);
  expect((await page.request.post("/api/watch/session", { data: { refreshToken: tokens.refreshToken } })).status()).toBe(401);

  // 12c. Watch Shortcuts: make a key, download a Shortcut file, then call the routes exactly as the Shortcuts do
  await page.goto("/more/watch");
  const shortcutsCard = page.locator("section[aria-labelledby='watch-shortcuts-h']");
  await shortcutsCard.getByLabel("Your password").fill(password);
  await shortcutsCard.getByRole("button", { name: "Set up Watch Shortcuts" }).click();
  const addButton = shortcutsCard.getByRole("link", { name: "Add FitPlan to my watch" });
  await expect(addButton).toBeVisible();
  await shortcutsCard.getByText("Show the key").click();
  const watchKey = (await shortcutsCard.getByLabel("Watch key").textContent())!.trim();
  expect(watchKey).toMatch(/^fw_[A-Za-z0-9_-]{43}$/);
  if (shots) await page.screenshot({ path: `${shots}/watch-shortcuts.png`, fullPage: false });
  const file = await page.request.get((await addButton.getAttribute("href"))!);
  expect(file.status()).toBe(200);
  expect(file.headers()["content-disposition"]).toBe("attachment");
  expect((await file.body()).subarray(0, 4).toString()).toBe("AEA1"); // signed Shortcut
  const asShortcut = { Authorization: `Bearer ${watchKey}` };
  const whatsNext = await (await page.request.get("/api/shortcuts/watch/next", { headers: asShortcut })).json();
  expect(whatsNext.state).toMatch(/set|done/);
  if (whatsNext.state === "set") {
    const logged = await page.request.post("/api/shortcuts/watch/log-next", { headers: asShortcut, data: { exerciseSlug: whatsNext.exerciseSlug, setNumber: String(whatsNext.setNumber), reps: "" } });
    expect(logged.status()).toBe(200);
    expect((await logged.json()).message).toMatch(/^Logged /);
    const again = await page.request.post("/api/shortcuts/watch/log-next", { headers: asShortcut, data: { exerciseSlug: whatsNext.exerciseSlug, setNumber: String(whatsNext.setNumber) } });
    expect(again.status()).toBe(409); // never twice
  }
  await page.reload();
  await page.getByRole("button", { name: "Sign out Watch Shortcuts" }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  // Wait for the sign-out itself (the bin icon hides while it's still running).
  await expect(page.getByText("No watches paired or Shortcut keys yet.")).toBeVisible();
  expect((await page.request.get("/api/shortcuts/watch/next", { headers: asShortcut })).status()).toBe(401);

  // 12d. Phase 13: recovery map, daily score, achievements, food ideas, fasting and profile
  await page.goto("/workout");
  const recovery = page.locator("section[aria-labelledby='recovery-title']");
  await expect(recovery).toBeVisible();
  await expect(recovery.getByRole("list", { name: "Recovery by muscle" })).toBeVisible(); // sets were logged earlier
  if (shots) await recovery.screenshot({ path: `${shots}/recovery.png` });
  await page.goto("/dashboard");
  const score = page.locator("section[aria-labelledby='daily-score-h']");
  await expect(score).toBeVisible();
  if (shots) await score.screenshot({ path: `${shots}/daily-score.png` });
  await page.goto("/progress/achievements");
  await expect(page.getByRole("heading", { level: 1, name: "Achievements" })).toBeVisible();
  await expect(page.getByText("First workout").first()).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/achievements.png`, fullPage: false });
  await page.goto("/food");
  // Plenty of today's calories are left (one meal logged), so the card always has ideas.
  const ideas = page.locator("section[aria-labelledby='gap-ideas-title']:visible");
  await expect(ideas.getByRole("link").first()).toBeVisible();
  const ideaName = (await ideas.getByRole("link").first().locator("p").first().textContent())!.trim();
  await ideas.getByRole("link").first().click();
  await expect(page).toHaveURL(/\/food\/add\?.*pick=/);
  await expect(page.getByText(ideaName, { exact: false }).first()).toBeVisible(); // Add food opened on that food
  await expect(page.getByText(/How many|Grams/).first()).toBeVisible(); // with its amount picker
  await page.goto("/food/fasting");
  await expect(page.getByRole("heading", { level: 1, name: "Fasting" })).toBeVisible();
  await page.getByRole("group", { name: "Fasting plan" }).getByRole("button").first().click();
  await page.getByRole("button", { name: /^Start .*fast$/ }).click();
  await expect(page.getByRole("timer", { name: "Time fasted" })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/fasting.png`, fullPage: false });
  await expect.poll(async () => (await admin!.from("fasting_logs").select("id").eq("user_id", userId!).is("ended_at", null)).data?.length).toBe(1);
  await page.getByRole("button", { name: /End fast/ }).click();
  await expect.poll(async () => (await admin!.from("fasting_logs").select("id").eq("user_id", userId!).is("ended_at", null)).data?.length).toBe(0);
  await page.goto("/more/profile");
  await expect(page.getByRole("heading", { level: 1, name: "Profile" })).toBeVisible();
  await page.getByLabel("Name").fill("E2E Tester");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await expect.poll(async () => (await admin!.from("profiles").select("display_name").eq("id", userId!).single()).data?.display_name).toBe("E2E Tester");
  if (shots) await page.screenshot({ path: `${shots}/profile.png`, fullPage: false });
  // No screen may be wider than the phone (a long email once pushed Profile off-screen; Today's meal line widened Today).
  for (const path of [
    "/dashboard", "/food", "/food/add", "/food/fasting", "/food/recipes", "/workout", "/workout/history", "/workout/stats",
    "/workout/exercises", "/progress", "/progress/body", "/progress/week", "/progress/achievements", "/activity", "/more",
    "/more/profile", "/more/watch", "/more/shortcuts", "/more/units", "/more/data",
    // Phase 15 screens.
    "/more/workout-settings", "/more/data/import", "/workout/routines", "/workout/routines/explore", "/workout/stats/year",
    "/workout/stats/report",
    // Phase 16 screens.
    "/workout/exercises/barbell-back-squat", "/more/workout-settings/avoid", "/more/connections",
  ]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    // Compare with the real screen width: on a phone the browser zooms out to fit wide content, so innerWidth grows too.
    const screenWidth = page.viewportSize()!.width;
    const overflow = (await page.evaluate(() => document.documentElement.scrollWidth)) - screenWidth;
    if (overflow > 1) {
      const wide = await page.evaluate((w) => {
        const out: string[] = [];
        for (const el of Array.from(document.querySelectorAll("main *"))) {
          const r = el.getBoundingClientRect();
          if (r.right > w + 1 && !Array.from(el.children).some((c) => c.getBoundingClientRect().right > w + 1)) {
            out.push(`${el.tagName.toLowerCase()}.${String((el as HTMLElement).className).slice(0, 60)} → ${Math.round(r.right)}px "${(el.textContent ?? "").trim().slice(0, 40)}"`);
          }
        }
        return out.slice(0, 6);
      }, screenWidth);
      console.log(`WIDE on ${path}:`, JSON.stringify(wide));
      const blocks = await page.evaluate(() => {
        const root = document.querySelector("main")!.firstElementChild!;
        const out: string[] = [];
        const walk = (el: Element, depth: number) => {
          for (const c of Array.from(el.children) as HTMLElement[]) {
            const prev = c.style.width;
            c.style.width = "min-content";
            const w = c.getBoundingClientRect().width;
            c.style.width = prev;
            if (w > 380) {
              out.push(`${"  ".repeat(depth)}${c.tagName.toLowerCase()}.${String(c.className).slice(0, 70)} min=${Math.round(w)} "${(c.textContent ?? "").trim().slice(0, 30)}"`);
              if (depth < 6) walk(c, depth + 1);
            }
          }
        };
        walk(root, 0);
        return out.slice(0, 25);
      });
      console.log(`BLOCKS on ${path}:\n${blocks.join("\n")}`);
    }
    expect(overflow, `${path} scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(1);
  }
  // The new cards must fit inside the screen (an outer element could hide content that sticks out).
  for (const [path, selector] of [
    ["/dashboard", "section[aria-labelledby='daily-score-h']"],
    ["/workout", "section[aria-labelledby='recovery-title']"],
    ["/food", "section[aria-labelledby='gap-ideas-title']"],
  ] as const) {
    await page.goto(path);
    const card = page.locator(`${selector}:visible`).first();
    await expect(card).toBeVisible();
    const box = (await card.boundingBox())!;
    const width = page.viewportSize()!.width;
    expect(box.x + box.width, `${selector} on ${path} ends at ${Math.round(box.x + box.width)}px, screen is ${width}px`).toBeLessThanOrEqual(width);
  }

  // 13. Body: save a measurement, upload a photo (resized in the browser, private storage), weekly check-in
  await page.goto("/progress/body");
  await page.getByLabel(/^Waist/).fill("88.5");
  await page.getByRole("button", { name: "Save measurements" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Measurements saved" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Waist\s*88.5 cm/ })).toBeVisible();
  await page.locator("#photo-input").setInputFiles("public/icons/icon-512.png");
  await expect(page.getByRole("status").filter({ hasText: "Front photo saved" })).toBeVisible();
  const thumb = page.getByRole("button", { name: /^Open front photo from/ }).first();
  await expect(thumb).toBeVisible();
  await expect.poll(() => thumb.locator("img").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
  const { data: photos } = await admin!.from("progress_photos").select("storage_path, width, height").eq("user_id", userId);
  expect(photos).toHaveLength(1);
  expect(photos![0]).toMatchObject({ width: 512, height: 512 });
  if (shots) await page.screenshot({ path: `${shots}/body.png`, fullPage: true });
  await admin!.storage.from("progress-photos").remove(photos!.map((p) => p.storage_path));

  await page.goto("/progress/week");
  await expect(page.getByRole("heading", { name: "This week" })).toBeVisible();
  await expect(page.getByText("88.5 cm")).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/week.png`, fullPage: true });

  // 13b. Recipes and meal plans: a recipe from My foods, logged from Add food, then a plan for the rest of today
  await admin!.from("custom_foods").insert({ user_id: userId!, name: "Chicken curry portion", serving_label: "1 bowl", kcal: 450, protein_g: 40, carbs_g: 12, fat_g: 25 });
  await page.goto("/food/recipes/new");
  await page.getByLabel("Name").fill("Curry night");
  await page.getByLabel("Servings").fill("2");
  await page.getByRole("button", { name: "Add ingredient" }).click();
  await page.getByRole("tab", { name: "My foods" }).click();
  await page.getByRole("button", { name: /Chicken curry portion/ }).first().click();
  await page.getByLabel("How many").fill("2");
  await page.getByRole("button", { name: "Add to recipe" }).click();
  await expect(page.getByText("Per serving (of 2)")).toBeVisible();
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(page.getByRole("link", { name: /Curry night/ })).toBeVisible();
  await expect(page.getByText(/450 kcal · P 40 g/)).toBeVisible();

  await page.goto("/food/add?meal=dinner");
  await page.getByRole("tab", { name: "Meals" }).click();
  await page.getByRole("button", { name: "Log Curry night" }).click();
  await expect(page.locator("section[aria-labelledby='meal-dinner']:visible").getByText("Curry night")).toBeVisible();

  await page.goto("/food/plan");
  await expect(page.getByRole("heading", { name: "Meal plan" })).toBeVisible();
  // Breakfast, lunch and dinner are logged today, so only a snack is left to plan (or nothing, if on target).
  await expect(page.getByText(/Every meal is logged|at your target|Snacks|Not enough to plan with/)).toBeVisible();
  const tomorrow = await page.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toLocaleDateString("en-CA");
  });
  await page.goto(`/food/plan?date=${tomorrow}`);
  await expect(page.getByRole("button", { name: "Log this plan" })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/plan.png`, fullPage: true });
  await page.getByRole("link", { name: "Shuffle: show another plan" }).click();
  await expect(page).toHaveURL(/rank=1/);
  await page.getByRole("button", { name: "Log this plan" }).click();
  await expect(page).toHaveURL(/\/food\?date=/);
  const { count: planned } = await admin!.from("food_logs").select("id", { count: "exact", head: true }).eq("user_id", userId!).eq("logged_on", tomorrow);
  expect(planned).toBeGreaterThan(0);

  // 14. Your data: the export is a ZIP of CSVs with this user's rows; then delete the account for real
  const exp = await page.request.get("/api/export");
  expect(exp.status()).toBe(200);
  expect(exp.headers()["content-type"]).toBe("application/zip");
  const { unzipSync, strFromU8 } = await import("fflate");
  const zip = unzipSync(new Uint8Array(await exp.body()));
  expect(Object.keys(zip)).toEqual(expect.arrayContaining(["README.txt", "food_logs.csv", "workout_sets.csv", "body_measurements.csv"]));
  expect(strFromU8(zip["food_logs.csv"])).toContain("Toast");
  expect(strFromU8(zip["food_logs.csv"])).not.toContain(userId!);
  expect(Object.keys(zip)).not.toContain("access_tokens.csv");

  await page.goto("/more/data");
  await page.getByRole("button", { name: "Delete my account…" }).click();
  const del = page.getByRole("button", { name: "Delete everything" });
  await expect(del).toBeDisabled();
  await page.getByRole("textbox", { name: /Type DELETE/ }).fill("DELETE");
  await del.click();
  await expect(page.getByRole("heading", { name: "Your account is deleted" })).toBeVisible();
  expect((await admin!.auth.admin.getUserById(userId!)).data.user).toBeNull();
  const { count: leftover } = await admin!.from("food_logs").select("id", { count: "exact", head: true }).eq("user_id", userId!);
  expect(leftover).toBe(0);
  userId = null; // nothing left for afterAll to clean up
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});
