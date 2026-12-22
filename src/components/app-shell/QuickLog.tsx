"use client";

import { Activity, Droplet, Dumbbell, Plus, Ruler, Scale, Utensils, type LucideIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ListGroup, ListRow } from "@/components/ui/list";
import { Sheet } from "@/components/ui/sheet";

interface QuickLink {
  title: string;
  subtitle: string;
  href: string;
  icon: LucideIcon;
}

/** The commonest logging actions. Links only: this adds no data fetching and no actions. */
const LINKS: QuickLink[] = [
  { title: "Food", subtitle: "Search, scan or quick add", href: "/food/add", icon: Utensils },
  { title: "Water", subtitle: "Add a glass", href: "/food#water-h", icon: Droplet },
  { title: "Weight", subtitle: "Today's weigh-in", href: "/progress#weight-h", icon: Scale },
  { title: "Workout", subtitle: "Start or resume", href: "/workout", icon: Dumbbell },
  { title: "Activity", subtitle: "Cardio, sport, steps", href: "/activity", icon: Activity },
  { title: "Measurements & photos", subtitle: "Tape and progress photos", href: "/progress/body", icon: Ruler },
];

/** The phone "+" floats only on these screens (Food and Workout have their own add / start actions). */
const FAB_PATHS = ["/dashboard", "/progress"];

/**
 * Quick log: a shortcut to the commonest logging screens, in a sheet titled "Log".
 * - `variant="fab"`: the round "+" on phones, above the tab bar and any dock; only on Today and Progress.
 * - `variant="sidebar"`: the "Log" button under the desktop sidebar items, on every page.
 * Its accessible name is "Open quick log" (never "Quick add": that name belongs to a tab in Add food).
 */
export function QuickLog({ variant }: { variant: "fab" | "sidebar" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {variant === "fab" ? (
        <QuickLogFab onOpen={() => setOpen(true)} />
      ) : (
        <Button type="button" className="w-full" onClick={() => setOpen(true)}>
          <Plus aria-hidden /> Log
        </Button>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="Log">
        <ListGroup>
          {LINKS.map((l) => (
            <ListRow key={l.href} href={l.href} onClick={() => setOpen(false)} icon={<l.icon />} iconTone="brand" title={l.title} subtitle={l.subtitle} />
          ))}
        </ListGroup>
      </Sheet>
    </>
  );
}

function QuickLogFab({ onOpen }: { onOpen: () => void }) {
  const pathname = usePathname();
  if (!FAB_PATHS.includes(pathname)) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Open quick log"
      className="fixed right-4 bottom-[calc(var(--tabbar-h)+var(--dock-h)+env(safe-area-inset-bottom)+1rem)] z-30 grid size-14 place-items-center rounded-full bg-brand text-brand-foreground shadow-raised transition-transform duration-(--dur-fast) active:scale-[0.96] md:hidden"
    >
      <Plus className="size-6" aria-hidden />
    </button>
  );
}
