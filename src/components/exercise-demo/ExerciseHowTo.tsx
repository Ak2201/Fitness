"use client";

import { CirclePlay } from "lucide-react";
import { useEffect, useState } from "react";
import { exerciseImageUrl } from "@/app/(app)/workout/exercises/imageActions";
import { Sheet } from "@/components/workout/Sheet";
import { demoForExercise } from "@/lib/exercises/demo/mapping";
import { ExerciseDemo } from "./ExerciseDemo";

const CUSTOM = /^custom-/;

/**
 * The logger's "How to" button: opens a sheet with the exercise's looping demo and form cues. A custom exercise with
 * its own picture shows that instead (a fresh 10-minute link, fetched when the sheet opens).
 */
export function ExerciseHowTo({
  slug,
  name,
  equipment,
  pattern,
  trackingType,
  className,
}: {
  slug: string;
  name: string;
  equipment: string;
  /** Custom exercises: the movement pattern and tracking type pick the drawing when the name doesn't. */
  pattern?: string | null;
  trackingType?: string | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const spec = demoForExercise({ slug, name, equipment, pattern, trackingType });

  useEffect(() => {
    if (!open || !CUSTOM.test(slug)) return;
    let live = true;
    exerciseImageUrl({ slug })
      .then((r) => {
        if (live && r.ok) setImageUrl(r.url);
      })
      .catch(() => undefined); // offline: the drawn demo still works
    return () => {
      live = false;
    };
  }, [open, slug]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} aria-label={`How to: ${name}`} aria-haspopup="dialog">
        <CirclePlay className="size-5" aria-hidden />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`How to: ${name}`}>
        {open && <ExerciseDemo spec={spec} name={name} imageUrl={imageUrl} />}
      </Sheet>
    </>
  );
}
