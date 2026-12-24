import Link from "next/link";
import { Calculator, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { dataTable, DisclosureSummary } from "@/components/progress/Disclosure";
import { DISCLAIMER } from "@/lib/config";
import type { BodyEstimates, NavyNeed } from "@/lib/progress/bodyEstimates";
import { formatGoalDate } from "@/lib/progress/goalDate";
import { formatBodyWeight, type WeightUnit } from "@/lib/units";

const SITE_WORDS: Record<NavyNeed, string> = { height: "height", sex: "sex", waist: "waist", neck: "neck", hips: "hips" };
const profileLink = (
  <Link href="/more/profile" className="font-medium text-brand-text hover:underline">
    Profile
  </Link>
);
const join = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);

function Flag({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 text-[13px] leading-[18px] font-medium text-warning-text">
      <TriangleAlert className="mt-px size-4 shrink-0" aria-hidden />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
const Note = ({ children }: { children: ReactNode }) => <p className="text-[13px] leading-[18px] text-muted-foreground">{children}</p>;

function Item({ label, value, children }: { label: string; value?: ReactNode; children: ReactNode }) {
  return (
    <li className="grid gap-1 rounded-xl border border-border-strong/40 p-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 text-sm font-medium">{label}</span>
        {value !== undefined && <span className="type-stat shrink-0 tabular-nums">{value}</span>}
      </div>
      {children}
    </li>
  );
}

/** Body estimates worked out in code from what's already logged: Navy body fat, BMI and FFMI. Nothing to enter here. */
export function BodyEstimatesCard({ estimates, unit }: { estimates: BodyEstimates; unit: WeightUnit }) {
  const { navy, bmi, ffmi, trend } = estimates;
  return (
    <section className="grid gap-4 rounded-2xl border border-border/70 bg-card p-4 shadow-card" aria-labelledby="estimates-h">
      <SectionHeader id="estimates-h" title="Body estimates" icon={Calculator} />
      <ul className="grid gap-3">
        <Item label="Body fat (Navy method)" value={navy.status === "ok" ? `${navy.pct} %` : undefined}>
          {navy.status === "ok" && (
            <>
              <Note>
                Estimate, often ±3–4 %. From your waist, neck{estimates.usesHips ? ", hips" : ""} and height on {formatGoalDate(navy.date)}.
              </Note>
              {navy.low && <Flag>Below the usual healthy range{navy.pct < 2 ? ". Check your measurements: this is lower than a body can be." : "."}</Flag>}
              {!navy.adult && <Note>These equations were made for adults and may not fit under 18.</Note>}
            </>
          )}
          {navy.status === "missing" &&
            (navy.need.includes("height") || navy.need.includes("sex") ? (
              <Note>
                Add your {join(navy.need.map((n) => SITE_WORDS[n]))} in {profileLink} to see this.
              </Note>
            ) : (
              <Note>Add {join(navy.need.map((n) => SITE_WORDS[n]))} to your measurements to see this.</Note>
            ))}
          {navy.status === "same-day" && (
            <Note>
              Measure waist{estimates.usesHips ? ", neck" : " and neck"}
              {estimates.usesHips ? " and hips" : ""} on the same day to see this.
            </Note>
          )}
          {navy.status === "invalid" && (
            <Flag>Your waist on {formatGoalDate(navy.date)} isn&apos;t larger than your neck, so there&apos;s no estimate. Check those measurements.</Flag>
          )}
        </Item>

        <Item label="BMI" value={bmi.status === "ok" ? bmi.bmi : undefined}>
          {bmi.status === "ok" ? (
            <>
              {bmi.healthyKg && (
                <Note>
                  Healthy range for your height: {formatBodyWeight(bmi.healthyKg[0], unit)}–{formatBodyWeight(bmi.healthyKg[1], unit)} (BMI 18.5–24.9).
                </Note>
              )}
              {bmi.band === "below" && <Flag>Below the usual healthy range.</Flag>}
              {bmi.band === "above" && <Note>Above the usual range for your height.</Note>}
              {!bmi.adult && <Note>Adult ranges don&apos;t apply under 18.</Note>}
              <Note>BMI ignores muscle, so muscular people can read high.</Note>
            </>
          ) : bmi.need.includes("height") ? (
            <Note>Add your height in {profileLink} to see this.</Note>
          ) : (
            <Note>Log a weigh-in to see this.</Note>
          )}
        </Item>

        <Item label="Lean mass index (FFMI)" value={ffmi.status === "ok" ? ffmi.ffmi : undefined}>
          {ffmi.status === "ok" && (
            <>
              <Note>
                About {formatBodyWeight(ffmi.leanKg, unit)} lean mass, from {ffmi.source === "navy" ? "the Navy estimate" : "the body fat you entered"} (
                {ffmi.bodyFatPct} %, {formatGoalDate(ffmi.date)}). Adjusted to 1.8 m tall: {ffmi.normalized}.
              </Note>
              {ffmi.doubtful && <Flag>Based on a body-fat number lower than a body can be. Check your measurements.</Flag>}
            </>
          )}
          {ffmi.status === "minor" && <Note>Not shown under 18.</Note>}
          {ffmi.status === "missing" &&
            (ffmi.need.includes("height") ? (
              <Note>Add your height in {profileLink} to see this.</Note>
            ) : ffmi.need.includes("weight") ? (
              <Note>Log a weigh-in to see this.</Note>
            ) : (
              <Note>Needs a body-fat number: the Navy estimate above, or one entered with a weigh-in.</Note>
            ))}
        </Item>
      </ul>

      {/* The measurements chart plots one tape site in cm/in; a % line would need a second axis, so the trend is a table. */}
      {trend.length > 1 && (
        <details className="group min-w-0">
          <DisclosureSummary>Body fat over time</DisclosureSummary>
          <table className={dataTable}>
            <thead>
              <tr>
                <th>Date</th>
                <th className="text-right">Navy estimate</th>
              </tr>
            </thead>
            <tbody>
              {[...trend].reverse().map((t) => (
                <tr key={t.date}>
                  <td>{formatGoalDate(t.date)}</td>
                  <td className="text-right">{t.pct} %</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}

      <Note>Worked out from what you&apos;ve logged; nothing to enter here. {DISCLAIMER}</Note>
    </section>
  );
}
