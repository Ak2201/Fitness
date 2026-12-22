import Link from "next/link";
import { cn } from "@/lib/utils";
import { isActive, NAV_ITEMS } from "./nav";

/** Pure nav renderer (no hooks) so it can be the static Suspense fallback too. */
export function NavList({ variant, pathname }: { variant: "sidebar" | "tabs"; pathname: string | null }) {
  if (variant === "sidebar") {
    return (
      <div className="grid gap-1">
        {NAV_ITEMS.map((item) => {
          const active = pathname !== null && isActive(item, pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-(--dur-fast)",
                active ? "bg-brand-soft font-semibold text-brand-text" : "font-medium text-muted-foreground hover:bg-surface-2 hover:text-foreground",
              )}
            >
              <item.icon className="size-5" aria-hidden />
              {item.label}
            </Link>
          );
        })}
      </div>
    );
  }

  return (
    <ul className="mx-auto grid h-16 max-w-lg grid-cols-5">
      {NAV_ITEMS.map((item) => {
        const active = pathname !== null && isActive(item, pathname);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex h-full flex-col items-center justify-center gap-1 text-[11px] leading-4 transition-colors duration-(--dur-fast) focus-visible:outline-offset-[-2px] active:scale-[0.96]",
                active ? "font-semibold text-foreground" : "font-medium text-muted-foreground",
              )}
            >
              {/* The orange pill means "you are here" (the selected-state use of the brand colour). */}
              <span className={cn("grid h-7 w-14 place-items-center rounded-full transition-colors duration-(--dur-base)", active && "bg-brand-soft text-brand-text")}>
                <item.icon className={cn("size-[22px]", active && "stroke-[2.25]")} aria-hidden />
              </span>
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
