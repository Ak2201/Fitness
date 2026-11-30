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
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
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
    <ul className="grid grid-cols-5">
      {NAV_ITEMS.map((item) => {
        const active = pathname !== null && isActive(item, pathname);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <item.icon className={cn("size-6", active && "stroke-[2.25]")} aria-hidden />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
