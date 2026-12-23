"use client";

import { ChevronDown, ChevronRight, Eye, EyeOff, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chip, chipRowScroll } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { ListGroup } from "@/components/ui/list";
import { StatusMessage } from "@/components/ui/status";
import { CustomExerciseActions } from "@/components/workout/CustomExerciseActions";
import { CustomExerciseForm, type EditableExercise } from "@/components/workout/CustomExerciseForm";
import { ExerciseDemoThumb } from "@/components/exercise-demo/ExerciseDemo";
import { Sheet } from "@/components/workout/Sheet";
import { demoForExercise } from "@/lib/exercises/demo/mapping";
import { EXERCISES, type Level } from "@/lib/training/library";
import { exerciseFacets, filterExercises, type FilterableExercise } from "@/lib/workouts/exerciseFilter";

const label = (s: string) => s.replace(/_/g, " ");

/** One of your custom exercises, as the page passes it in. */
export type BrowserCustomExercise = EditableExercise & { archived: boolean };
/** Demo details for your custom exercises, by slug: the movement pattern and a signed link to your picture. */
export type CustomDemoInfo = Readonly<Record<string, { pattern: string | null; imageUrl: string | null }>>;

type Item = FilterableExercise & { level?: Level; instructions?: readonly string[]; edit?: EditableExercise };

const LIBRARY: Item[] = EXERCISES.map((e) => ({ ...e }));

export function ExerciseBrowser({ custom = [], demos = {} }: { custom?: readonly BrowserCustomExercise[]; demos?: CustomDemoInfo }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState<string | null>(null);
  const [equipment, setEquipment] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const mine: Item[] = useMemo(() => custom.map((c) => ({ ...c, custom: true, edit: c })), [custom]);
  const all = useMemo(() => [...mine, ...LIBRARY], [mine]);
  const { muscles, equipment: kit } = useMemo(() => exerciseFacets(all), [all]);

  const filter = { query, muscle, equipment, includeSecondary: true };
  const results = filterExercises(all, filter);
  const yours = results.filter((e) => e.custom);
  const library = results.filter((e) => !e.custom);
  const archived = filterExercises(mine, { ...filter, archived: "only" });
  const archivedTotal = custom.filter((c) => c.archived).length;
  const filtering = Boolean(query.trim() || muscle || equipment);

  const row = (e: Item) => (
    <li key={e.slug}>
      <details className="group">
        <summary
          data-demo-host
          className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 transition-colors duration-(--dur-fast) hover:bg-surface-2 focus-visible:outline-offset-[-2px] [&::-webkit-details-marker]:hidden"
        >
          <ExerciseDemoThumb
            spec={demoForExercise({
              slug: e.slug,
              name: e.name,
              equipment: e.equipment,
              pattern: demos[e.slug]?.pattern,
              primaryMuscle: e.primaryMuscle,
              secondaryMuscles: e.secondaryMuscles,
            })}
            imageUrl={demos[e.slug]?.imageUrl}
            className="size-12 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] leading-5 font-medium break-words">{e.name}</p>
            <p className="text-[13px] leading-[18px] text-muted-foreground capitalize">
              {label(e.primaryMuscle)} · {label(e.equipment)}
            </p>
          </div>
          {e.custom ? (
            <Badge variant="secondary">{e.archived ? "archived" : "yours"}</Badge>
          ) : (
            e.level && (
              <Badge variant="outline" className="capitalize">
                {e.level}
              </Badge>
            )
          )}
          <ChevronDown className="size-4 shrink-0 text-subtle transition-transform duration-(--dur-fast) group-open:rotate-180" aria-hidden />
        </summary>
        <div className="grid gap-2 border-t border-border/70 bg-surface-2 px-4 py-3 text-sm">
          {e.instructions && e.instructions.length > 0 && (
            <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
              {e.instructions.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          )}
          {e.secondaryMuscles && e.secondaryMuscles.length > 0 && (
            <p className="text-muted-foreground capitalize">Also works: {e.secondaryMuscles.map(label).join(", ")}</p>
          )}
          <Link href={`/workout/exercises/${e.slug}`} className="flex min-h-11 w-fit items-center gap-1 font-medium text-brand-text hover:underline">
            Your progress and history <ChevronRight className="size-4" aria-hidden />
          </Link>
          {e.edit && <CustomExerciseActions exercise={e.edit} archived={Boolean(e.archived)} compact onMessage={setNotice} />}
        </div>
      </details>
    </li>
  );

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

      <div className="grid gap-1">
        <div className={chipRowScroll} role="group" aria-label="Filter by muscle">
          {[null, ...muscles].map((m) => (
            <Chip key={m ?? "all"} selected={muscle === m} onClick={() => setMuscle(m)} className="capitalize">
              {m ? label(m) : "All"}
            </Chip>
          ))}
        </div>
        <div className={chipRowScroll} role="group" aria-label="Filter by equipment">
          {[null, ...kit].map((m) => (
            <Chip key={m ?? "all"} selected={equipment === m} onClick={() => setEquipment(m)} className="capitalize">
              {m ? label(m) : "All equipment"}
            </Chip>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums" aria-live="polite">
          {results.length} exercise{results.length === 1 ? "" : "s"}
        </p>
        <div className="flex flex-wrap gap-2">
          {filtering && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setQuery("");
                setMuscle(null);
                setEquipment(null);
              }}
            >
              Clear filters
            </Button>
          )}
          <Button
            type="button"
            variant="tonal"
            onClick={() => {
              setNotice(null);
              setCreating(true);
            }}
          >
            <Plus aria-hidden /> Create exercise
          </Button>
        </div>
      </div>

      {notice && (
        <StatusMessage tone="success" role="status">
          {notice}
        </StatusMessage>
      )}

      {yours.length > 0 && <ListGroup label="Your exercises">{yours.map(row)}</ListGroup>}

      {library.length > 0 && <ListGroup label={yours.length > 0 ? "Library" : undefined}>{library.map(row)}</ListGroup>}

      {results.length === 0 && <EmptyState icon={Search}>No exercises match. Try another word or clear the filters.</EmptyState>}

      {archivedTotal > 0 && (
        <div className="grid gap-2">
          <Button type="button" variant="outline" aria-pressed={showArchived} onClick={() => setShowArchived((s) => !s)} className="w-fit">
            {showArchived ? <EyeOff aria-hidden /> : <Eye aria-hidden />} Show archived ({archivedTotal})
          </Button>
          {showArchived &&
            (archived.length > 0 ? (
              <ListGroup label="Archived">{archived.map(row)}</ListGroup>
            ) : (
              <p className="text-[13px] leading-[18px] text-muted-foreground">No archived exercises match these filters.</p>
            ))}
        </div>
      )}

      <Sheet open={creating} onClose={() => setCreating(false)} title="Create exercise">
        <CustomExerciseForm
          mode={{
            kind: "create",
            initialName: query.trim(),
            onDone: () => {
              setCreating(false);
              setNotice("Exercise created. Find it under Your exercises.");
              router.refresh();
            },
          }}
          cancelLabel="Cancel"
          onCancel={() => setCreating(false)}
        />
      </Sheet>
    </div>
  );
}
