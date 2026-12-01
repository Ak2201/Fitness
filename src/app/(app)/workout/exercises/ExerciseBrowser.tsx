"use client";

import { ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { EXERCISES, MUSCLES, type Muscle } from "@/lib/training/library";
import { cn } from "@/lib/utils";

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
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          type="search"
          placeholder="Search exercises or equipment"
          aria-label="Search exercises"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-11 pl-9 text-base"
        />
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filter by muscle">
        {[null, ...usedMuscles].map((m) => (
          <button
            key={m ?? "all"}
            type="button"
            aria-pressed={muscle === m}
            onClick={() => setMuscle(m)}
            className={cn(
              "h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium capitalize transition-colors",
              muscle === m ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
            )}
          >
            {m ? label(m) : "All"}
          </button>
        ))}
      </div>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {results.length} exercise{results.length === 1 ? "" : "s"}
      </p>

      <ul className="grid gap-2">
        {results.map((e) => (
          <li key={e.slug}>
            <details className="group rounded-xl border bg-card">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{e.name}</p>
                  <p className="text-sm capitalize text-muted-foreground">
                    {label(e.primaryMuscle)} · {label(e.equipment)}
                  </p>
                </div>
                <Badge variant="outline" className="capitalize">{e.level}</Badge>
              </summary>
              <div className="border-t px-4 py-3 text-sm">
                <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
                  {e.instructions.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
                {e.secondaryMuscles.length > 0 && (
                  <p className="mt-2 capitalize text-muted-foreground">Also works: {e.secondaryMuscles.map(label).join(", ")}</p>
                )}
                <Link href={`/workout/exercises/${e.slug}`} className="mt-3 flex w-fit items-center gap-1 font-medium text-primary hover:underline">
                  Your progress and history <ChevronRight className="size-4" aria-hidden />
                </Link>
              </div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
