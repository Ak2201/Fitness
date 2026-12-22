import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalendarDays, Clock, Dumbbell, Gauge } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { AvoidedProgramNote } from "@/components/workout/AvoidedProgramNote";
import { RoutinePreview } from "@/components/workout/routines/RoutinePreview";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import { DISCLAIMER } from "@/lib/config";
import { DEFAULT_UNITS } from "@/lib/units";
import { EQUIPMENT_LABELS, getProgram, LEVEL_LABELS, programToRoutines } from "@/lib/workouts/routineLibrary";
import { SaveProgramButton } from "./SaveProgramButton";

export const metadata: Metadata = { title: "Program" };

export default function ProgramPage({ params }: PageProps<"/workout/routines/explore/[programId]">) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <Suspense fallback={<PageSkeleton hero={false} cards={3} />}>
        <ProgramContent params={params} />
      </Suspense>
    </div>
  );
}

async function ProgramContent({ params }: { params: Promise<{ programId: string }> }) {
  const { programId } = await params;
  const program = getProgram(programId);
  if (!program) notFound();
  const routines = programToRoutines(program);
  const facts = [
    { icon: Gauge, label: LEVEL_LABELS[program.level] },
    { icon: CalendarDays, label: `${program.daysPerWeek} days a week` },
    { icon: Dumbbell, label: EQUIPMENT_LABELS[program.equipment] },
    { icon: Clock, label: `~${program.minutes} min` },
  ];

  return (
    <>
      <div className="grid gap-3">
        <PageHeader back={{ href: "/workout/routines/explore", label: "Explore" }} wrap title={program.name} />
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] leading-[18px] text-muted-foreground" aria-label="About this program">
          {facts.map(({ icon: Icon, label }) => (
            <li key={label} className="flex items-center gap-1">
              <Icon className="size-3.5 text-brand-text" aria-hidden /> {label}
            </li>
          ))}
        </ul>
        <p className="text-sm">{program.description}</p>
      </div>

      {/* Phase 16: a note when the program uses exercises on your avoid list. */}
      <Suspense fallback={null}>
        <AvoidedProgramNote program={program} />
      </Suspense>

      <SaveProgramButton programId={program.id} programName={program.name.slice(0, 40)} />

      {routines.map((r, i) => (
        <section key={r.name} className="grid gap-3" aria-labelledby={`routine-${i}`}>
          <SectionHeader id={`routine-${i}`} title={r.name} count={`${r.exercises.length} exercises`} />
          {r.notes && <p className="text-sm">{r.notes}</p>}
          <RoutinePreview
            units={DEFAULT_UNITS}
            exercises={r.exercises.map((e) => {
              const ex = EXERCISES_BY_SLUG.get(e.exerciseSlug);
              return { key: e.exerciseSlug, name: ex?.name ?? e.exerciseSlug, trackingType: ex?.trackingType ?? "weight_reps", supersetGroup: e.supersetGroup, restSeconds: e.restSeconds, notes: e.notes, sets: e.sets };
            })}
          />
        </section>
      ))}

      <p className="text-[13px] leading-[18px] text-muted-foreground">
        Sets show a rep range or a time. The first time you do a routine you choose the weight; after that each set gets a target from last time. {DISCLAIMER}
      </p>
    </>
  );
}
