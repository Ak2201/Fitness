import { Braces, ShieldAlert } from "lucide-react";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { API_RATE_LIMIT_PER_HOUR, DEFAULT_DAYS, MAX_DAYS } from "@/lib/api/read";
import { caption, cardSection, insetBlock } from "../styles";

const ENDPOINTS: { path: string; what: string }[] = [
  { path: "/api/v1/workouts", what: "Finished workouts with every set (weightKg, reps, rpe, seconds, metres)." },
  { path: "/api/v1/body-weight", what: "Weigh-ins (weightKg, bodyFatPct)." },
  { path: "/api/v1/nutrition", what: "Daily food totals (kcal, proteinG, carbsG, fatG)." },
  { path: "/api/v1/activity", what: "Activities and imported workouts (minutes, kcal)." },
];

/** Wraps instead of scrolling sideways, so the page stays put at phone width. */
const codeBlock = `${insetBlock} block font-mono text-xs leading-5 break-all whitespace-pre-wrap`;

/** The read API (Phase 16), explained on the Shortcuts page. Examples use a placeholder, never a real key. */
export function ApiGuide({ baseUrl }: { baseUrl: string }) {
  return (
    <section className={cardSection} aria-labelledby="api-h">
      <div className="grid gap-1">
        <SectionHeader id="api-h" icon={Braces} title="API" />
        <p className="text-sm text-muted-foreground">
          Fetch your own data as JSON, for a spreadsheet, a script or another app. Make a key above with &ldquo;Can read my data&rdquo; switched
          on, then send it in the Authorization header.
        </p>
      </div>

      <div className="grid gap-2">
        <h3 className="text-[15px] leading-5 font-medium">Endpoints</h3>
        <ul className="grid gap-2">
          {ENDPOINTS.map((e) => (
            <li key={e.path} className="grid gap-0.5">
              <code className="font-mono text-xs break-all text-foreground">GET {e.path}</code>
              <span className={caption}>{e.what}</span>
            </li>
          ))}
        </ul>
        <p className={caption}>
          Add <span className="font-mono">?from=YYYY-MM-DD&amp;to=YYYY-MM-DD</span> to choose the days (both included). Without them you get the
          last {DEFAULT_DAYS} days; one request covers at most {MAX_DAYS} days. Weights are in kilograms and distances in metres, whatever units
          the app shows.
        </p>
      </div>

      <div className="grid gap-2">
        <h3 className="text-[15px] leading-5 font-medium">Example</h3>
        <code className={codeBlock} aria-label="Example request">
          {`curl -H "Authorization: Bearer fp_YOUR_KEY" \\\n  "${baseUrl}/api/v1/body-weight?from=2026-01-01&to=2026-01-31"`}
        </code>
        <p className={caption}>
          Replace <span className="font-mono">fp_YOUR_KEY</span> with your key. Replies: 200 with the data, 400 for dates it can&apos;t use, 401
          for a missing or revoked key, 403 for a key that can&apos;t read, 429 when the limit is reached.
        </p>
        <p className={caption}>
          Each key can make {API_RATE_LIMIT_PER_HOUR} requests an hour, shared with any Shortcuts that use it.
        </p>
      </div>

      <div className={`${insetBlock} flex gap-3`} role="note" aria-label="Privacy">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning-text" aria-hidden />
        <p className="text-[13px] leading-[18px] text-foreground">
          A key that can read sees your health data: workouts, weight, food and activity. Keep it secret, don&apos;t paste it into websites you
          don&apos;t trust, and revoke it above to cut off access straight away.
        </p>
      </div>
    </section>
  );
}
