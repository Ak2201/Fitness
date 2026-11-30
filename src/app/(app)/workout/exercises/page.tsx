import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { EXERCISES } from "@/lib/training/library";
import { ExerciseBrowser } from "./ExerciseBrowser";

export const metadata: Metadata = { title: "Exercise library" };

export default function ExercisesPage() {
  return (
    <div className="grid gap-5">
      <Link href="/workout" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Workout
      </Link>
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Exercise library</h1>
        <p className="text-muted-foreground">{EXERCISES.length} exercises with step-by-step instructions.</p>
      </header>
      <ExerciseBrowser />
    </div>
  );
}
