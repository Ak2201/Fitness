import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { DISCLAIMER } from "@/lib/config";
import { PROGRAMS } from "@/lib/workouts/routineLibrary";
import { ProgramExplorer } from "./ProgramExplorer";

export const metadata: Metadata = { title: "Explore programs" };

/** Explore: ready-made programs (static, written by us); pick one to see its routines and save it. */
export default function ExplorePage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader back={{ href: "/workout", label: "Workout" }} title="Explore programs" description="Ready-made routines. Save one to your routines and start it like any other." />
      <ProgramExplorer programs={PROGRAMS} />
      <p className="text-[13px] leading-[18px] text-muted-foreground">Programs are general guides. Pick weights that let you finish every set with good form. {DISCLAIMER}</p>
    </div>
  );
}
