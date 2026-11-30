import { Skeleton } from "@/components/ui/skeleton";

/** Generic loading placeholder: a hero block and a few cards. */
export function PageSkeleton({ hero = true, cards = 3 }: { hero?: boolean; cards?: number }) {
  return (
    <div className="grid gap-5" aria-busy="true" aria-label="Loading">
      {hero && <Skeleton className="h-48 w-full rounded-2xl" />}
      {Array.from({ length: cards }, (_, i) => (
        <Skeleton key={i} className="h-24 w-full rounded-xl" />
      ))}
    </div>
  );
}
