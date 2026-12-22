"use client";

import { useState } from "react";
import { Compass, Dumbbell, House, Weight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip, chipRowWrap } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { ListGroup, ListRow } from "@/components/ui/list";
import { LEVELS } from "@/lib/training/library";
import {
  dayOptions,
  EQUIPMENT_LABELS,
  filterPrograms,
  LEVEL_LABELS,
  NO_FILTERS,
  PROGRAM_EQUIPMENT,
  type LibraryProgram,
  type ProgramEquipment,
  type ProgramFilters,
} from "@/lib/workouts/routineLibrary";

const EQUIPMENT_ICON: Record<ProgramEquipment, React.ReactNode> = { gym: <Dumbbell />, dumbbells: <Weight />, bodyweight: <House /> };

function FilterRow<T extends string | number>({
  label,
  options,
  value,
  onChange,
  format,
}: {
  label: string;
  options: readonly T[];
  value: T | null;
  onChange: (v: T | null) => void;
  format: (v: T) => string;
}) {
  return (
    <div role="group" aria-label={label} className="grid gap-1">
      <p className="type-overline px-1 text-muted-foreground" aria-hidden>
        {label}
      </p>
      <div className={chipRowWrap}>
        <Chip selected={value === null} onClick={() => onChange(null)}>
          Any
        </Chip>
        {options.map((o) => (
          <Chip key={o} selected={value === o} onClick={() => onChange(value === o ? null : o)}>
            {format(o)}
          </Chip>
        ))}
      </div>
    </div>
  );
}

/** Explore: the built-in programs with level, equipment and days filters. */
export function ProgramExplorer({ programs }: { programs: readonly LibraryProgram[] }) {
  const [filters, setFilters] = useState<ProgramFilters>(NO_FILTERS);
  const shown = filterPrograms(programs, filters);
  const set = <K extends keyof ProgramFilters>(k: K) => (v: ProgramFilters[K]) => setFilters((f) => ({ ...f, [k]: v }));
  const filtered = filters.level !== null || filters.equipment !== null || filters.days !== null;

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <FilterRow label="Level" options={LEVELS} value={filters.level} onChange={set("level")} format={(l) => LEVEL_LABELS[l]} />
        <FilterRow label="Equipment" options={PROGRAM_EQUIPMENT} value={filters.equipment} onChange={set("equipment")} format={(e) => EQUIPMENT_LABELS[e]} />
        <FilterRow label="Days per week" options={dayOptions(programs)} value={filters.days} onChange={set("days")} format={(d) => `${d} days`} />
      </div>
      <p className="px-1 text-sm text-muted-foreground" aria-live="polite">
        {shown.length} {shown.length === 1 ? "program" : "programs"}
      </p>
      {shown.length > 0 ? (
        <ListGroup aria-label="Programs">
          {shown.map((p) => (
            <ListRow
              key={p.id}
              href={`/workout/routines/explore/${p.id}`}
              icon={EQUIPMENT_ICON[p.equipment]}
              iconTone="brand"
              title={p.name}
              subtitle={`${LEVEL_LABELS[p.level]} · ${EQUIPMENT_LABELS[p.equipment]} · ~${p.minutes} min`}
            />
          ))}
        </ListGroup>
      ) : (
        <EmptyState
          icon={Compass}
          action={
            filtered ? (
              <Button type="button" variant="tonal" onClick={() => setFilters(NO_FILTERS)}>
                Clear filters
              </Button>
            ) : undefined
          }
        >
          No program matches those filters.
        </EmptyState>
      )}
    </div>
  );
}
