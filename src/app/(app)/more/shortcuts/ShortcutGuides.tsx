import { ChevronDown } from "lucide-react";
import { SectionHeader } from "@/components/layout/SectionHeader";

/** Signed "Save workouts to Health" Shortcut built by scripts/make-health-shortcut.mjs. */
const HEALTH_SHORTCUT_FILE = "/shortcuts/FitPlan-Health.shortcut";
const Url = ({ baseUrl, path }: { baseUrl: string; path: string }) => <span className="break-all font-mono text-xs">{`${baseUrl}${path}`}</span>;
const Code = ({ children }: { children: React.ReactNode }) => <span className="rounded bg-surface-2 px-1 font-mono text-xs">{children}</span>;
const Request = ({ baseUrl, path, fields }: { baseUrl: string; path: string; fields: [string, string, string][] }) => (
    <li>
      Add <b>Get Contents of URL</b>. URL: <Url baseUrl={baseUrl} path={path} />. Tap the arrow to show more, then:
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        <li>
          Method: <b>POST</b>
        </li>
        <li>
          Headers → Add new header: key <Code>Authorization</Code>, value <Code>Bearer fp_…</Code> (your key, after one space)
        </li>
        <li>
          Request Body: <b>JSON</b>, then add:{" "}
          {fields.map(([type, key, value], i) => (
            <span key={key}>
              {i > 0 && "; "}
              {type} <Code>{key}</Code> = {value}
            </span>
          ))}
        </li>
      </ul>
    </li>
  );
const ShowReply = () => (
    <>
      <li>
        Add <b>Get Dictionary Value</b>: get Value for <Code>message</Code> in Contents of URL.
      </li>
      <li>
        Add <b>Show Result</b> (or <b>Speak Text</b>) with the Dictionary Value, so you hear &quot;Logged 78.4 kg.&quot;
      </li>
    </>
  );
/** Steps are numbered by a CSS counter, each number in a 24 px circle. */
const STEPS =
  "grid gap-3 px-4 pb-4 text-sm [counter-reset:step] *:relative *:min-h-6 *:pl-9 *:[counter-increment:step] *:before:absolute *:before:top-0 *:before:left-0 *:before:grid *:before:size-6 *:before:place-items-center *:before:rounded-full *:before:bg-surface-2 *:before:text-xs *:before:font-semibold *:before:text-foreground *:before:tabular-nums *:before:content-[counter(step)]";

const Guide = ({ id, title, intro, children }: { id?: string; title: string; intro: string; children: React.ReactNode }) => (
    <details id={id} className="group scroll-mt-20 overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 text-[15px] leading-5 font-medium transition-colors duration-(--dur-fast) hover:bg-surface-2 focus-visible:outline-offset-[-2px] [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          {title}
          <span className="block text-[13px] leading-[18px] font-normal text-muted-foreground">{intro}</span>
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--dur-base) group-open:rotate-180" aria-hidden />
      </summary>
      <ol className={STEPS}>{children}</ol>
    </details>
  );

/** Step-by-step recipes for the iPhone Shortcuts app, with this site's real address filled in. */
export function ShortcutGuides({ baseUrl }: { baseUrl: string }) {
  return (
    <section className="grid gap-3" aria-labelledby="guides-h">
      <SectionHeader id="guides-h" title="Set up a shortcut (about 5 minutes each)" />
      <p className="text-sm text-muted-foreground">
        Make a key above first. In the Shortcuts app, tap <b>+</b> to make a new shortcut and add these actions in order. Search for each action by its name.
      </p>

      <Guide title="Log my weight" intro={'Say "Hey Siri, log my weight" and tell it the number.'}>
        <li>
          Name the shortcut <b>Log my weight</b> (that&apos;s what you&apos;ll say to Siri).
        </li>
        <li>
          Add <b>Ask for Input</b>: Input Type <b>Number</b>, prompt <Code>Weight in kg?</Code>, and turn on Allow Decimal Numbers.
        </li>
        <Request baseUrl={baseUrl} path="/api/shortcuts/weight" fields={[["Number", "weightKg", "Provided Input"]]} />
        <ShowReply />
      </Guide>

      <Guide title="Quick add food" intro="Pick the meal, say the calories, done.">
        <li>
          Name it <b>Quick add</b>.
        </li>
        <li>
          Add <b>List</b> with four items: <Code>breakfast</Code>, <Code>lunch</Code>, <Code>dinner</Code>, <Code>snack</Code>.
        </li>
        <li>
          Add <b>Choose from List</b> (it uses the List).
        </li>
        <li>
          Add <b>Ask for Input</b>: Input Type <b>Number</b>, prompt <Code>Calories?</Code>.
        </li>
        <Request
          baseUrl={baseUrl}
          path="/api/shortcuts/food"
          fields={[
            ["Text", "meal", "Chosen Item"],
            ["Number", "kcal", "Provided Input"],
          ]}
        />
        <ShowReply />
        <li className="text-muted-foreground">
          Optional: add Number fields <Code>protein</Code>, <Code>carbs</Code>, <Code>fat</Code> (grams) and a Text field <Code>name</Code>.
        </li>
      </Guide>

      <Guide
        id="health-sync"
        title="Sync Apple Watch & Health automatically"
        intro="Active energy, steps, weight and today's Watch workouts. Runs when you open the app, from Sync now, and at set times."
      >
        <li>
          Make a new shortcut and name it exactly <Code>FitPlan Sync</Code> (or change the name under Activity → Shortcut name).
        </li>
        <li>
          Add <b>Find Health Samples</b>: Type <b>Active Energy</b>, Start Date <b>is today</b>. Then <b>Calculate Statistics</b>: <b>Sum</b>.
        </li>
        <li>
          Add <b>Find Health Samples</b>: Type <b>Steps</b>, Start Date <b>is today</b>. Then <b>Calculate Statistics</b>: <b>Sum</b>.
        </li>
        <li>
          Add <b>Find Health Samples</b>: Type <b>Weight</b>, Start Date <b>is today</b>, Sort by Start Date, <b>Latest First</b>, Limit <b>1</b>.
        </li>
        <li>
          Add <b>Find Health Samples</b>: Type <b>Workouts</b>, Start Date <b>is today</b>. (Some iOS versions call this action <b>Find Workouts</b>.)
        </li>
        <li>
          Add <b>Repeat with Each</b> over those workouts. Inside the repeat, add:
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li>
              <b>Format Date</b>: Repeat Item → <b>Start Date</b>, Date Format <b>ISO 8601</b>, Include Time on.
            </li>
            <li>
              <b>Get Time Between Dates</b>: from Repeat Item&apos;s <b>Start Date</b> to its <b>End Date</b>, in <b>Minutes</b>.
            </li>
            <li>
              <b>Dictionary</b> with: Text <Code>type</Code> = Repeat Item → <b>Type</b>; Text <Code>start</Code> = Formatted Date; Number <Code>minutes</Code> = Time Between
              Dates; optional Number <Code>kcal</Code> = Repeat Item&apos;s energy (if your iOS lists it; otherwise the app estimates it).
            </li>
            <li>
              <b>Add to Variable</b>: name it <Code>Workouts</Code>.
            </li>
          </ul>
        </li>
        <Request
          baseUrl={baseUrl}
          path="/api/shortcuts/health"
          fields={[
            ["Number", "activeKcal", "the first Statistics Result"],
            ["Number", "steps", "the second Statistics Result"],
            ["Number", "weightKg", "the Weight Health Samples (tap it and choose Value)"],
            ["Array", "workouts", "the Workouts variable"],
          ]}
        />
        <li>
          Add <b>Get Dictionary Value</b> (<Code>message</Code>) and <b>Show Notification</b> with it, so you see &quot;Synced … 9,812 steps, 1 new workout.&quot;
        </li>
        {/* Phase 16: save workouts logged on the phone to Apple Health (src/app/api/shortcuts/health/{pending,saved}). */}
        <li>
          <b>Save phone workouts to Health (optional).</b> The next steps ask the app for workouts you logged on your phone that aren&apos;t in Health yet, and save each one.
          {/* Phase 17: the same steps as a signed file (scripts/make-health-shortcut.mjs); served as a download (next.config.ts). */}
          <span className="mt-1 block text-muted-foreground">
            Or skip them:{" "}
            <a href={HEALTH_SHORTCUT_FILE} download className="font-medium text-brand-text underline underline-offset-2">
              Add the ready-made Shortcut
            </a>{" "}
            (<Code>FitPlan-Health</Code>, a separate Shortcut) and paste your key when asked. Then add <b>Run Shortcut</b>: <Code>FitPlan-Health</Code> as the last step here,
            so it runs with every sync. Before the first run, open its Health step (the one that logs the workout) and check the type, date and duration; after it, check
            in the Health app that the workout shows your session&apos;s start time and a strength type. If not, delete it there and use the steps below instead.
          </span>
        </li>
        <Request baseUrl={baseUrl} path="/api/shortcuts/health/pending" fields={[["Number", "weightKg", "the Weight Health Samples (optional, for a closer calorie estimate)"]]} />
        <li>
          Add <b>Get Dictionary Value</b>: get Value for <Code>workouts</Code> in Contents of URL.
        </li>
        <li>
          Add <b>Repeat with Each</b> over that Dictionary Value. Inside the repeat, add:
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li>
              <b>Get Dictionary Value</b> actions on the Repeat Item: <Code>start</Code>, <Code>end</Code>, <Code>minutes</Code> and <Code>kcal</Code>.
            </li>
            <li>
              <b>Log Workout</b>: Type <b>Traditional Strength Training</b>, Start Date = start, End Date = end (if it asks for a Duration instead, use minutes),
              Calories = kcal. Keep this type even for cardio days, so the app recognises the workout when it comes back from Health.
            </li>
            <li>
              <b>Get Contents of URL</b>: <Url baseUrl={baseUrl} path="/api/shortcuts/health/saved" />, Method <b>POST</b>, the same Authorization header, Request Body{" "}
              <b>JSON</b> with Text <Code>id</Code> = Repeat Item → <Code>id</Code>. This marks it as saved, so it&apos;s never saved twice.
            </li>
          </ul>
        </li>
        <li className="text-muted-foreground">
          Only workouts finished in the last 3 days are offered. Workouts started on the FitPlan watch app are left out (the watch saves them itself), and so are imported ones. The
          calories are an estimate from the workout&apos;s length and your weight; if you wear an Apple Watch at the gym, you can leave Calories empty, as the Watch already
          measures your energy. Nothing is counted twice: when this sync or a full Health export brings a saved workout back, a strength workout starting within 3 minutes of a
          gym session in the app is treated as that session.
        </li>
        <li>Run it once by hand (tap ▶) and allow Health access when asked.</li>
        <li>
          <b>When you open the app:</b> in the app go to <b>Activity</b> and turn on <b>Sync when I open the app</b>. The app hands over to Shortcuts for a second (at most
          every 3 hours); tap <b>◀ FitPlan</b> at the top left to come back. <b>Sync now</b> on the same card does it any time.
        </li>
        <li>
          <b>Without opening the app:</b> Shortcuts → <b>Automation</b> tab → <b>+</b> → <b>Time of Day</b> (for example 07:00, then again 21:30), Daily, <b>Run
          Immediately</b> → add <b>Run Shortcut</b>: <Code>FitPlan Sync</Code>.
        </li>
        <li className="text-muted-foreground">
          Your Watch saves to Health on your iPhone, so this picks up everything it recorded. Running it often is fine: the day&apos;s totals are replaced and each workout is
          added once, also if you import the full Health export later. Imported workouts never add calories on top of Apple&apos;s active energy. Set Health&apos;s weight unit to
          kg.
        </li>
      </Guide>

      <Guide title="Open a page straight away" intro="Log lunch, start a workout, or weigh in with one tap. No key needed.">
        <li>
          Add <b>Open URLs</b> with one of: <Url baseUrl={baseUrl} path="/food/add?meal=lunch" />, <Url baseUrl={baseUrl} path="/workout" />, <Url baseUrl={baseUrl} path="/progress" />.
        </li>
        <li>Add it to your home screen, Action Button or Back Tap from the shortcut&apos;s menu.</li>
        <li className="text-muted-foreground">
          On iPhone these open in Safari, not the home-screen app (iOS keeps them separate), so sign in once in Safari too.
        </li>
      </Guide>
    </section>
  );
}
