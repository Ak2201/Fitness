import { ChevronDown } from "lucide-react";

const Url = ({ baseUrl, path }: { baseUrl: string; path: string }) => <span className="break-all font-mono text-xs">{`${baseUrl}${path}`}</span>;
const Code = ({ children }: { children: React.ReactNode }) => <span className="rounded bg-muted px-1 font-mono text-xs">{children}</span>;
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
const Guide = ({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) => (
    <details className="group rounded-xl border bg-card">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-medium">
        <span className="flex-1">
          {title}
          <span className="block text-sm font-normal text-muted-foreground">{intro}</span>
        </span>
        <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <ol className="grid list-decimal gap-2 px-4 pb-4 pl-9 text-sm">{children}</ol>
    </details>
  );

/** Step-by-step recipes for the iPhone Shortcuts app, with this site's real address filled in. */
export function ShortcutGuides({ baseUrl }: { baseUrl: string }) {
  return (
    <section className="grid gap-3" aria-labelledby="guides-h">
      <h2 id="guides-h" className="font-semibold">
        Set up a shortcut (about 5 minutes each)
      </h2>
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

      <Guide title="Sync Apple Health every night" intro="Active energy and weight go to the app automatically at 23:30.">
        <li>
          In Shortcuts, open the <b>Automation</b> tab → <b>+</b> → <b>Time of Day</b>: <Code>23:30</Code>, Daily. Choose <b>Run Immediately</b>, then <b>New Blank
          Automation</b>.
        </li>
        <li>
          Add <b>Find Health Samples</b>: Type <b>Active Energy</b>, filter Start Date <b>is today</b>.
        </li>
        <li>
          Add <b>Calculate Statistics</b>: <b>Sum</b> of Health Samples.
        </li>
        <li>
          Add another <b>Find Health Samples</b>: Type <b>Weight</b>, Start Date <b>is today</b>, Sort by Start Date, <b>Latest First</b>, Limit <b>1</b>.
        </li>
        <Request
          baseUrl={baseUrl}
          path="/api/shortcuts/health"
          fields={[
            ["Number", "activeKcal", "Statistics Result"],
            ["Number", "weightKg", "Health Samples (tap it and choose Value)"],
          ]}
        />
        <li>Run it once by hand (tap ▶) and allow Health access when asked.</li>
        <li className="text-muted-foreground">
          Weight is sent in the unit the Health app uses, so set Health to kg. Days with no weigh-in just sync energy. Missed nights can be filled in with the full export
          under Activity &amp; Apple Health.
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
