import Link from "next/link";
import { Dumbbell } from "lucide-react";
import { Suspense, type ReactNode } from "react";
import { APP_NAME } from "@/lib/config";
import { ActiveNavList } from "./ActiveNavList";
import { NavList } from "./NavList";

/**
 * Mobile: bottom tab bar. Desktop (md+): left sidebar with the same items.
 * The nav renders statically first; the active-tab highlight streams in (it needs the URL).
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-muted/30 md:flex">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-background px-3 py-5 md:flex">
        <Link href="/dashboard" className="mb-8 flex items-center gap-2 px-3 text-lg font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Dumbbell className="size-4" aria-hidden />
          </span>
          {APP_NAME}
        </Link>
        <nav aria-label="Main">
          <Suspense fallback={<NavList variant="sidebar" pathname={null} />}>
            <ActiveNavList variant="sidebar" />
          </Suspense>
        </nav>
      </aside>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-6 pb-28 md:px-8 md:pb-10">{children}</main>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <Suspense fallback={<NavList variant="tabs" pathname={null} />}>
          <ActiveNavList variant="tabs" />
        </Suspense>
      </nav>
    </div>
  );
}
