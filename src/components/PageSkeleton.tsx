import { Skeleton } from "@/components/ui/skeleton";

/**
 * Loading placeholder shaped like the page it stands in for.
 * - `variant="cards"` (default): a hero block (`hero`) and a few cards (`cards`).
 * - `"list"`: one grouped list of five rows.
 * - `"stats"`: a 2×2 grid of stat tiles and one chart card.
 * - `"logger"`: header bar, three stat blocks, two exercise blocks.
 */
export function PageSkeleton({ hero = true, cards = 3, variant = "cards" }: { hero?: boolean; cards?: number; variant?: "cards" | "list" | "stats" | "logger" }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6" aria-busy="true" aria-label="Loading">
      {variant === "cards" && (
        <>
          {hero && <Skeleton className="h-56 w-full rounded-3xl" />}
          {Array.from({ length: cards }, (_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </>
      )}
      {variant === "list" && (
        <div className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border/70 bg-card">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex h-14 items-center gap-3 px-4">
              <Skeleton className="size-9 shrink-0" />
              <Skeleton className="h-4 w-2/5" />
            </div>
          ))}
        </div>
      )}
      {variant === "stats" && (
        <>
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-20 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-64 w-full rounded-2xl" />
        </>
      )}
      {variant === "logger" && (
        <>
          <Skeleton className="h-14 w-full" />
          <div className="grid grid-cols-3 gap-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-20 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-64 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </>
      )}
    </div>
  );
}
