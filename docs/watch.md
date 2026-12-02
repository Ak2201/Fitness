# FitPlan on Apple Watch

There are two ways to log from your wrist:
- **Watch Shortcuts** (nothing to install): "Log next set" and "What's next" in the Shortcuts app on the watch.
- **The FitPlan watch app** (installed with Xcode): the full experience, described further down.

## Watch Shortcuts (quickest)
1. **Make a key.** On your iPhone, open FitPlan → **More → Apple Watch → Watch Shortcuts**, confirm your password and tap **Copy key**.
2. **Add the Shortcuts.** Tap **Add "Log next set"** and **Add "What's next"**. Each opens the Shortcuts app; paste the key when it asks, then tap **Add Shortcut**.
3. **Use them.** Open **Shortcuts** on your Apple Watch, or add the Shortcuts complication to a watch face.

What they do:
- **Log next set**
  - Shows the next set of your workout with its target, e.g. "Bench Press · set 2 of 3, 60 kg × 8".
  - **Done** logs it at the target. **Change reps** asks for the reps, then logs. **Cancel** logs nothing.
  - Afterwards it starts the watch's timer for the exercise's rest time, and says what's next.
  - If no workout is open, it starts your plan's next session first.
  - Inside a superset it alternates exercises and only rests after the last one.
- **What's next:** shows the same thing without logging.

Signing a key out (Your watches and keys → bin icon) stops it at once.

For development:
- **Shortcut files:** made and signed by `node scripts/make-watch-shortcuts.mjs [site address]` (macOS only, uses Apple's `shortcuts sign`). The output goes to `public/shortcuts/`; re-run it if the site address or the steps change.
- **Server secret:** needs `WATCH_KEY_SECRET` (32 random bytes, base64) on the server. Without it the feature is off; changing it signs every key out.

A standalone watch app (no iPhone app needed) for logging gym sessions from your wrist. It talks to the same
FitPlan server as the website, so workouts started on the watch show up on the web straight away and the other way round.

## What it does
- **Start:** continue the workout in progress, your plan's next session, any routine, or an empty workout.
- **Log:** one page per exercise.
  - Each set shows **W** for warm-ups or its working-set number, the target and last time's numbers. Tap a set, turn the **Digital Crown** to change weight or reps (or use − / +), then **Log set**.
  - Targets are worked out on the server, exactly as on the web.
- **Rest:** the timer starts after each set (straight to the next exercise inside a superset). Use ±15 s or Skip. The watch taps your wrist when rest is over.
- **Apple Health:** the session runs as an Apple Watch strength workout. The screen stays on, heart rate and calories show live, and the workout is saved to Apple Health.
  - FitPlan never counts it twice: the Health sync and the Health export import both skip it, because the gym session is already in the app.
- **Bad signal:** sets are kept on the watch and sent when the connection is back. You can only finish once every set has reached FitPlan.
- **Finish:** a summary with time, sets, volume and any records.

## Install on your watch (free Apple ID)
You need: this Mac with Xcode, your iPhone with the watch paired, and a USB cable.

1. **Sign in to Xcode.** Xcode → Settings → Accounts → **+** → Apple ID. A free account works.
2. **Set your signing values.** Copy `watch/Config/Local.xcconfig.example` to `watch/Config/Local.xcconfig`.
   - Set `DEVELOPMENT_TEAM` to the Team ID shown under your account in Xcode.
   - Set `BUNDLE_ID_PREFIX` to something of your own, e.g. `com.yourname`.
3. **Generate and open the project.** Run `cd watch && xcodegen`, then open `watch/FitPlanWatch.xcodeproj`.
4. **Turn on Developer Mode.**
   - Plug in the iPhone. On the iPhone: Settings → Privacy & Security → Developer Mode → On (it restarts).
   - On the watch: Settings → Privacy & Security → Developer Mode → On.
5. **Run.** In Xcode, choose your watch as the run destination (top bar) and press **Run** (▶).
   - The first time, trust the developer on the watch: Settings → General → VPN & Device Management.
6. **Pair.** On the watch, FitPlan asks for a code. On your phone, open FitPlan → **More → Apple Watch**, confirm your password and type the code shown into the watch. It works once and only for 10 minutes. Your password never goes on the watch.
7. **Allow Health access.** The first time you start a workout, the watch asks to read heart rate and calories and to save workouts. Allow it.

**Free Apple ID:** apps installed this way stop opening after 7 days. Plug in and press Run again to refresh.
Your pairing and workouts are kept. A paid Apple Developer account ($99/year) makes it last a year.

## Signing a watch out
On the web: More → Apple Watch → the bin icon next to the watch → **Sign out**. It stops working at once,
even if it's offline. To use it again, pair it with a new code.

## For development
- **Logic:** lives in `watch/FitPlanCore`, a Swift package (models, units, set logic, rest timer, outbox, API client). Run its tests on the Mac with `cd watch/FitPlanCore && swift test`.
- **Units:** weights and distances round exactly like the web app. Both test suites check the shared fixture `tests/fixtures/units-parity.json`.
- **Screens and Health:** in `watch/FitPlanWatch` (SwiftUI).
- **Server side:**
  - Pairing: `src/lib/watch/pairing.ts` and `src/app/(app)/more/watch`.
  - Routes: `/api/watch/*` via `src/lib/watch/route.server.ts`.
  - Shared workout logic: `src/lib/workouts/service.server.ts`.
  - Tables: `watch_devices` and `watch_pairings`, with the functions `watch_claim_pairing()` and `watch_sign_out()`.
- **Simulator walkthrough:** pairs, starts a routine, logs a set, rests and finishes, with screenshots in the test result.
  1. Run `npm run dev`.
  2. Put `API_SCHEME = http` and `API_HOST = localhost:3000` in `Local.xcconfig`.
  3. Get a code under More → Apple Watch.
  4. Run:
  ```bash
  cd watch && TEST_RUNNER_FITPLAN_PAIR_CODE=XXXX-XXXX xcodebuild -project FitPlanWatch.xcodeproj -scheme FitPlanWatch -destination 'platform=watchOS Simulator,name=Apple Watch Series 12 (46mm)' -derivedDataPath build CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual test
  ```
