import Link from "next/link";
import { ChevronRight, Sparkles } from "lucide-react";
import { ProgressBar, ProgressRing } from "@/components/ui/progress";
import { DISCLAIMER } from "@/lib/config";
import type { DailyScore } from "@/lib/progress/dailyScore";
import { cn } from "@/lib/utils";

/** The day's score as a small ring beside its verdict, then each part with the points it earned. */
export function DailyScoreCard({ score }: { score: DailyScore }) {
  const p = score.score === null ? 0 : score.score / 100;
  return (
    <section aria-labelledby="daily-score-h" className="grid gap-4 rounded-2xl border border-border/70 bg-card p-4 shadow-card">
      <div className="flex items-center gap-3">
        <ProgressRing value={p} size={72} stroke={6} label={score.score === null ? "No score yet today" : `Today's score: ${score.score} out of 100`}>
          <div className="grid justify-items-center" aria-hidden>
            <span className="type-stat">{score.score ?? "–"}</span>
            <span className="text-xs leading-none font-medium text-muted-foreground">of 100</span>
          </div>
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h2 id="daily-score-h" className="flex min-w-0 items-center gap-1.5 text-base font-semibold">
              <Sparkles className="size-4 shrink-0 text-brand-text" aria-hidden /> Today&apos;s score
            </h2>
            <Link href="/progress/achievements" className="-my-2 inline-flex h-11 shrink-0 items-center gap-0.5 text-sm font-medium text-brand-text hover:underline">
              Badges <ChevronRight className="size-4" aria-hidden />
            </Link>
          </div>
          <p className="text-sm text-muted-foreground">{score.headline}</p>
        </div>
      </div>

      {score.parts.length > 0 && (
        <ul className="grid gap-3" aria-label="How your score adds up">
          {score.parts.map((part) => (
            <li key={part.id} className="grid gap-1">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="min-w-0 font-medium">{part.label}</span>
                <span className={cn("shrink-0 tabular-nums", part.points === part.maxPoints ? "font-semibold text-brand-text" : "text-muted-foreground")}>
                  {part.points}/{part.maxPoints}
                </span>
              </div>
              <ProgressBar value={part.maxPoints ? part.points / part.maxPoints : 0} size="sm" decorative />
              <p className="text-[13px] leading-[18px] text-muted-foreground">{part.detail}</p>
            </li>
          ))}
        </ul>
      )}

      <p className="text-[13px] leading-[18px] text-muted-foreground">Only parts with data today count. {DISCLAIMER}</p>
    </section>
  );
}
