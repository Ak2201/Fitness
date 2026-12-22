import Link from "next/link";
import { Award, ChevronRight } from "lucide-react";

/** Link card from Progress to the badges page. */
export function AchievementsLink() {
  return (
    <Link href="/progress/achievements" className="flex items-center gap-3 rounded-3xl border bg-card px-4 py-3 transition-colors hover:bg-muted/50">
      <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand-text" aria-hidden>
        <Award className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">Achievements</span>
        <span className="block text-sm text-muted-foreground">Badges you&apos;ve earned and what&apos;s next</span>
      </span>
      <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
    </Link>
  );
}
