import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A floating bar for a form's main actions (spec 4.16): sticky above the tab bar and any dock, in flow, so it never
 * covers the last row once the page is scrolled to its end. Children share the width equally (outline left, primary
 * right). Put it last inside the form / page grid. Never give it your own `bottom` offset.
 */
export function StickyActionBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "sticky bottom-[calc(var(--tabbar-h)+var(--dock-h)+env(safe-area-inset-bottom)+0.5rem)] z-20 -mx-1 flex gap-3 rounded-3xl border border-border/70 bg-card/95 p-2 shadow-raised backdrop-blur *:min-w-0 *:flex-1",
        className,
      )}
    >
      {children}
    </div>
  );
}
