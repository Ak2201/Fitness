import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The header of a page (spec 4.1). Put it first inside the page grid, which stays the direct child of `<main>`:
 * `<div className="grid grid-cols-[minmax(0,1fr)] gap-6"><PageHeader … />…</div>`.
 * - `title`: rendered in the page's one `<h1>` (`titleId` sets its id).
 * - `overline`: small caps line above the title (e.g. the date). `description`: one muted line below.
 * - `back`: `{ href, label }`: chevron + the parent screen's name ("Food", "Workout", "Progress", "More", "Exercises").
 * - `actions`: at most two icon buttons (with their accessible names) or one small button.
 * - `wrap`: let a long dynamic title (routine / workout name) wrap instead of truncating.
 */
export function PageHeader({
  title,
  overline,
  description,
  back,
  actions,
  titleId,
  wrap = false,
  className,
}: {
  title: ReactNode;
  overline?: ReactNode;
  description?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
  titleId?: string;
  wrap?: boolean;
  className?: string;
}) {
  return (
    <header className={cn("grid gap-1", className)}>
      {back && (
        <Link href={back.href} className="-ml-2 inline-flex h-11 w-fit items-center gap-1 rounded-lg px-2 text-sm font-medium text-muted-foreground transition-colors duration-(--dur-fast) hover:text-foreground">
          <ChevronLeft className="size-4" aria-hidden /> {back.label}
        </Link>
      )}
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          {overline && <p className="type-overline text-muted-foreground">{overline}</p>}
          <h1 id={titleId} className={cn("type-title", wrap ? "whitespace-normal" : "truncate")}>
            {title}
          </h1>
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
      {description && <p className="text-sm text-muted-foreground">{description}</p>}
    </header>
  );
}
