"use client";

import { ChevronDown, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Chip, chipRowScroll } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { ListGroup } from "@/components/ui/list";
import { initials } from "@/components/workout/ExerciseCard";
import { EXERCISES, MUSCLES, type Muscle } from "@/lib/training/library";

const label = (s: string) => s.replace(/_/g, " ");

export function ExerciseBrowser() {
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState<Muscle | null>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EXERCISES.filter(
      (e) =>
        (!muscle || e.primaryMuscle === muscle || e.secondaryMuscles.includes(muscle)) &&
        (!q || e.name.toLowerCase().includes(q) || label(e.equipment).includes(q)),
    );
  }, [query, muscle]);

  const usedMuscles = MUSCLES.filter((m) => EXERCISES.some((e) => e.primaryMuscle === m));

  return (
    <div className="grid gap-4">
      <div className="sticky top-0 z-10 -mx-4 bg-background/90 px-4 py-2 backdrop-blur">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            placeholder="Search exercises or equipment"
            aria-label="Search exercises"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      <div className={chipRowScroll} role="group" aria-label="Filter by muscle">
        {[null, ...usedMuscles].map((m) => (
          <Chip key={m ?? "all"} selected={muscle === m} onClick={() => setMuscle(m)} className="capitalize">
            {m ? label(m) : "All"}
          </Chip>
        ))}
      </div>

      <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums" aria-live="polite">
        {results.length} exercise{results.length === 1 ? "" : "s"}
      </p>

      {results.length > 0 && (
        <ListGroup>
          {results.map((e) => (
            <li key={e.slug}>
              <details className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 transition-colors duration-(--dur-fast) hover:bg-surface-2 focus-visible:outline-offset-[-2px] [&::-webkit-details-marker]:hidden">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold text-muted-foreground" aria-hidden>
                    {initials(e.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] leading-5 font-medium">{e.name}</p>
                    <p className="text-[13px] leading-[18px] text-muted-foreground capitalize">
                      {label(e.primaryMuscle)} · {label(e.equipment)}
                    </p>
                  </div>
                  <Badge variant="outline" className="capitalize">
                    {e.level}
                  </Badge>
                  <ChevronDown className="size-4 shrink-0 text-subtle transition-transform duration-(--dur-fast) group-open:rotate-180" aria-hidden />
                </summary>
                <div className="border-t border-border/70 bg-surface-2 px-4 py-3 text-sm">
                  <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
                    {e.instructions.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                  {e.secondaryMuscles.length > 0 && <p className="mt-2 text-muted-foreground capitalize">Also works: {e.secondaryMuscles.map(label).join(", ")}</p>}
                  <Link href={`/workout/exercises/${e.slug}`} className="mt-1 flex min-h-11 w-fit items-center gap-1 font-medium text-brand-text hover:underline">
                    Your progress and history <ChevronRight className="size-4" aria-hidden />
                  </Link>
                </div>
              </details>
            </li>
          ))}
        </ListGroup>
      )}
    </div>
  );
}
