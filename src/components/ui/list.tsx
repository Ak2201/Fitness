import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { MouseEventHandler, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { IconTile, type Tone } from "./icon-tile";

/**
 * A rounded group of rows with hairlines between them (spec 4.4). Renders a `<ul>`; children are `ListRow`s (or your
 * own `<li>`s). `label` adds an overline heading above the group (pass `labelId` to give that `<h2>` an id).
 * `flat` drops the border and shadow, for action menus inside a sheet.
 */
export function ListGroup({
  children,
  label,
  labelId,
  flat = false,
  className,
  ...rest
}: {
  children: ReactNode;
  label?: string;
  labelId?: string;
  flat?: boolean;
  className?: string;
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  const list = (
    <ul
      className={cn(
        "divide-y divide-border/70 overflow-hidden",
        flat ? "-mx-4" : "rounded-2xl border border-border/70 bg-card shadow-card",
        className,
      )}
      {...rest}
    >
      {children}
    </ul>
  );
  if (!label) return list;
  return (
    <div className="grid gap-2">
      <h2 id={labelId} className="type-overline px-1 text-muted-foreground">
        {label}
      </h2>
      {list}
    </div>
  );
}

export interface ListRowProps {
  /** With `href` the row is a link; with only `onClick` a button; with neither a plain row. */
  href?: string;
  onClick?: MouseEventHandler<HTMLElement>;
  /** The icon element (e.g. `<Scale />`), shown in a 36 px tile. */
  icon?: ReactNode;
  iconTone?: Tone;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Trailing text, e.g. a number (tabular). */
  value?: ReactNode;
  /** Custom trailing node (badge, switch, button). */
  trailing?: ReactNode;
  /** Defaults to true for links. */
  chevron?: boolean;
  /** Danger-coloured title and icon, no chevron. */
  destructive?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-current"?: "page" | undefined;
}

const ROW =
  "flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-(--dur-fast) focus-visible:outline-offset-[-2px]";
const ROW_INTERACTIVE = "hover:bg-surface-2 active:bg-surface-3";

/** One row of a `ListGroup` (renders its own `<li>`): icon tile, title + subtitle, trailing value and chevron. */
export function ListRow({
  href,
  onClick,
  icon,
  iconTone = "neutral",
  title,
  subtitle,
  value,
  trailing,
  chevron,
  destructive = false,
  className,
  ...aria
}: ListRowProps) {
  const showChevron = destructive ? false : (chevron ?? Boolean(href));
  const body = (
    <>
      {icon && <IconTile tone={destructive ? "danger" : iconTone}>{icon}</IconTile>}
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-[15px] leading-5 font-medium", destructive && "text-danger-text")}>{title}</span>
        {subtitle && <span className="block truncate text-[13px] leading-[18px] text-muted-foreground">{subtitle}</span>}
      </span>
      {value != null && <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{value}</span>}
      {trailing}
      {showChevron && <ChevronRight className="size-4 shrink-0 text-subtle" aria-hidden />}
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} onClick={onClick} className={cn(ROW, ROW_INTERACTIVE, className)} {...aria}>
          {body}
        </Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={cn(ROW, ROW_INTERACTIVE, className)} {...aria}>
          {body}
        </button>
      ) : (
        <div className={cn(ROW, className)} {...aria}>
          {body}
        </div>
      )}
    </li>
  );
}
