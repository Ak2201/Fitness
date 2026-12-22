import Link from "next/link";
import { ChevronRight, Sparkles } from "lucide-react";
import { DISCLAIMER } from "@/lib/config";
import type { DailyScore } from "@/lib/progress/dailyScore";
import { cn } from "@/lib/utils";

const SIZE = 112;
const STROKE = 10;

/** The day's score as a ring, then each part with the points it earned. */
export function DailyScoreCard({ score }: { score: DailyScore }) {
  const r = (SIZE - STROKE) / 2;
  const c = 2 * Math.PI * r;
  const p = score.score === null ? 0 : score.score / 100;
  return (
    <section aria-labelledby="daily-score-h" className="grid gap-4 rounded-3xl border bg-card p-4">
      <div className="flex items-center gap-4">
        <div
          className="relative grid shrink-0 place-items-center"
          style={{ width: SIZE, height: SIZE }}
          role="img"
          aria-label={score.score === null ? "No score yet today" : `Today's score: ${score.score} out of 100`}
        >
          <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="-rotate-90" aria-hidden>
            <circle cx={SIZE / 2} cy={SIZE / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth={STROKE} />
            <circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={r}
              fill="none"
              stroke="var(--brand)"
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={c}
              strokeDashoffset={c * (1 - p)}
              className="transition-[stroke-dashoffset] duration-500"
            />
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center" aria-hidden>
            <div>
              <p className="text-3xl font-bold tabular-nums">{score.score ?? "–"}</p>
              <p className="text-xs text-muted-foreground">of 100</p>
            </div>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="daily-score-h" className="flex items-center gap-1.5 font-semibold">
            <Sparkles className="size-4 text-brand-text" aria-hidden /> Today&apos;s score
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{score.headline}</p>
        </div>
      </div>

      {score.parts.length > 0 && (
        <ul className="grid gap-2.5" aria-label="How your score adds up">
          {score.parts.map((part) => (
            <li key={part.id} className="grid gap-1">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">{part.label}</span>
                <span className={cn("tabular-nums", part.points === part.maxPoints ? "font-semibold text-brand-text" : "text-muted-foreground")}>
                  {part.points}/{part.maxPoints}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div className="h-full rounded-full bg-brand" style={{ width: `${part.maxPoints ? (part.points / part.maxPoints) * 100 : 0}%` }} />
              </div>
              <p className="text-xs text-muted-foreground">{part.detail}</p>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Only parts with data today count. {DISCLAIMER}</p>
        <Link href="/progress/achievements" className="flex shrink-0 items-center gap-1 text-sm font-medium text-brand-text hover:underline">
          Badges <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
    </section>
  );
}
