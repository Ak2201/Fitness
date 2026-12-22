import Link from "next/link";
import { Dumbbell } from "lucide-react";
import { Suspense, type ReactNode } from "react";
import { APP_NAME } from "@/lib/config";
import { ActiveNavList } from "./ActiveNavList";
import { NavList } from "./NavList";
import { QuickLog } from "./QuickLog";

/**
 * Mobile: bottom tab bar. Desktop (md+): left sidebar with the same items.
 * The nav renders statically first; the active-tab highlight streams in (it needs the URL).
 *
 * Bottom of the screen (see "Bottom stack contract" in globals.css): the tab bar carries `data-tabbar`; `<main>`
 * reserves room for it and for one dock (`data-dock`), so the last content can always be scrolled into view.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background md:flex">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-border/70 bg-background px-3 py-5 md:flex">
        <Link href="/dashboard" className="mb-8 flex items-center gap-2 rounded-lg px-3 text-lg font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-brand text-brand-foreground">
            <Dumbbell className="size-4" aria-hidden />
          </span>
          {APP_NAME}
        </Link>
        <nav aria-label="Main">
          <Suspense fallback={<NavList variant="sidebar" pathname={null} />}>
            <ActiveNavList variant="sidebar" />
          </Suspense>
        </nav>
        <div className="mt-4">
          <QuickLog variant="sidebar" />
        </div>
      </aside>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-5 pb-[calc(var(--tabbar-h)+var(--dock-h)+env(safe-area-inset-bottom)+1.5rem)] md:px-8 md:pt-8">
        {children}
      </main>

      {/* The phone "+" (Today and Progress only): it needs the URL, so it streams in like the active tab. */}
      <Suspense>
        <QuickLog variant="fab" />
      </Suspense>

      <nav
        aria-label="Main"
        data-tabbar
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border/70 bg-background/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <Suspense fallback={<NavList variant="tabs" pathname={null} />}>
          <ActiveNavList variant="tabs" />
        </Suspense>
      </nav>
    </div>
  );
}
