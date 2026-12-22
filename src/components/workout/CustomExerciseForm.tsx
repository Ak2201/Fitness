"use client";

import { Camera, Lock, X } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { createCustomExercise } from "@/app/(app)/workout/actions";
import { updateCustomExercise } from "@/app/(app)/workout/exercises/actions";
import { Button } from "@/components/ui/button";
import { Chip, chipRowWrap } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { StatusMessage } from "@/components/ui/status";
import { EQUIPMENT, MUSCLES, type Equipment, type Muscle } from "@/lib/training/library";
import { TRACKING_LABELS, TRACKING_TYPES, type TrackingType } from "@/lib/workouts/tracking";
import { cn } from "@/lib/utils";

const label = (s: string) => s.replace(/_/g, " ");

/** An existing custom exercise, for editing. */
export interface EditableExercise {
  slug: string;
  name: string;
  primaryMuscle: Muscle;
  secondaryMuscles: readonly Muscle[];
  equipment: Equipment;
  mechanic: "compound" | "isolation";
  trackingType: TrackingType;
}

type Mode =
  | { kind: "create"; initialName?: string; workoutId?: string; onDone: (slug: string) => void }
  | { kind: "edit"; exercise: EditableExercise; onDone: () => void };

/**
 * Create or edit a custom exercise: name, main and other muscles, equipment, how it's measured and type, and optionally
 * a picture. The server validates everything again and works out the movement pattern itself. The picture is uploaded
 * only after the exercise is saved (re-encoded in the browser first, which strips location and other metadata); if
 * that fails the exercise stays saved and the picture can be added later from the exercise page.
 */
export function CustomExerciseForm({ mode, onCancel, cancelLabel = "Back" }: { mode: Mode; onCancel: () => void; cancelLabel?: string }) {
  const start0 = mode.kind === "edit" ? mode.exercise : null;
  const [name, setName] = useState(start0?.name ?? (mode.kind === "create" ? (mode.initialName ?? "") : ""));
  const [primaryMuscle, setMuscle] = useState<Muscle>(start0?.primaryMuscle ?? "chest");
  const [secondary, setSecondary] = useState<Muscle[]>(start0 ? [...start0.secondaryMuscles] : []);
  const [equipment, setEquipment] = useState<Equipment>(start0?.equipment ?? "dumbbell");
  const [mechanic, setMechanic] = useState<"compound" | "isolation">(start0?.mechanic ?? "isolation");
  const [trackingType, setTrackingType] = useState<TrackingType>(start0?.trackingType ?? "weight_reps");
  const [error, setError] = useState<string | null>(null);
  const [picture, setPicture] = useState<File | null>(null);
  /** Set when the exercise was saved but its picture wasn't: the form only offers to continue (never saves twice). */
  const [savedWithoutPicture, setSavedWithoutPicture] = useState<{ done: () => void; error: string } | null>(null);
  const [pending, start] = useTransition();
  const otherId = useId();
  const pictureInput = useRef<HTMLInputElement>(null);

  const toggleSecondary = (m: Muscle) => setSecondary((s) => (s.includes(m) ? s.filter((x) => x !== m) : [...s, m]));
  const pickPrimary = (m: Muscle) => {
    setMuscle(m);
    setSecondary((s) => s.filter((x) => x !== m));
  };

  /** Uploads the chosen picture (if any) for a just-saved exercise, then finishes. */
  const finish = async (slug: string, done: () => void) => {
    if (picture) {
      const { uploadExercisePicture } = await import("@/components/exercise-demo/uploadPicture");
      const r = await uploadExercisePicture(slug, picture);
      if (!r.ok) return setSavedWithoutPicture({ done, error: r.error });
    }
    done();
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (savedWithoutPicture) return savedWithoutPicture.done();
    setError(null);
    const fields = { name, primaryMuscle, secondaryMuscles: secondary, equipment, mechanic, trackingType };
    start(async () => {
      if (mode.kind === "create") {
        const r = await createCustomExercise({ ...fields, workoutId: mode.workoutId });
        if (r.ok && r.id) {
          const slug = r.id;
          await finish(slug, () => mode.onDone(slug));
        } else if (!r.ok) setError(r.error);
      } else {
        const r = await updateCustomExercise({ ...fields, slug: mode.exercise.slug });
        if (r.ok) await finish(mode.exercise.slug, mode.onDone);
        else setError(r.error);
      }
    });
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <label className="grid gap-1.5 text-sm font-medium">
        Name
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required className="font-normal" />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Main muscle
        <NativeSelect value={primaryMuscle} onChange={(e) => pickPrimary(e.target.value as Muscle)} className="font-normal capitalize">
          {MUSCLES.map((m) => (
            <option key={m} value={m}>
              {label(m)}
            </option>
          ))}
        </NativeSelect>
      </label>
      <fieldset className="grid gap-1.5" aria-describedby={otherId}>
        <legend className="text-sm font-medium">Other muscles worked</legend>
        <p id={otherId} className="text-[13px] leading-[18px] text-muted-foreground">
          Optional. They count half in your muscle stats.
        </p>
        <div className={chipRowWrap}>
          {MUSCLES.filter((m) => m !== primaryMuscle).map((m) => (
            <Chip key={m} selected={secondary.includes(m)} onClick={() => toggleSecondary(m)} className="capitalize">
              {label(m)}
            </Chip>
          ))}
        </div>
      </fieldset>
      <label className="grid gap-1.5 text-sm font-medium">
        Equipment
        <NativeSelect value={equipment} onChange={(e) => setEquipment(e.target.value as Equipment)} className="font-normal capitalize">
          {EQUIPMENT.map((m) => (
            <option key={m} value={m}>
              {label(m)}
            </option>
          ))}
        </NativeSelect>
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        How it&apos;s measured
        <NativeSelect value={trackingType} onChange={(e) => setTrackingType(e.target.value as TrackingType)} className="font-normal">
          {TRACKING_TYPES.map((t) => (
            <option key={t} value={t}>
              {TRACKING_LABELS[t].name} ({TRACKING_LABELS[t].example})
            </option>
          ))}
        </NativeSelect>
      </label>
      <fieldset className="grid gap-1.5">
        <legend className="text-sm font-medium">Type</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["compound", "isolation"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMechanic(m)}
              aria-pressed={mechanic === m}
              className={cn(
                "min-h-11 min-w-0 rounded-lg border px-2 py-1.5 text-sm font-medium transition-colors duration-(--dur-fast) active:scale-[0.98]",
                mechanic === m ? "border-brand bg-brand-soft text-foreground" : "border-border-strong/40 bg-card hover:bg-surface-2",
              )}
            >
              {m === "compound" ? "Compound (many joints)" : "Isolation (one joint)"}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid gap-1.5" disabled={Boolean(savedWithoutPicture)}>
        <legend className="text-sm font-medium">Picture</legend>
        <p className="flex items-start gap-1.5 text-[13px] leading-[18px] text-muted-foreground">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden /> Optional. Shown instead of the drawn demo; private to you. Location data is removed
          before upload.
        </p>
        <input
          ref={pictureInput}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => setPicture(e.target.files?.[0] ?? null)}
        />
        {picture ? (
          <div className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm">{picture.name}</span>
            <Button
              type="button"
              variant="ghost"
              aria-label="Remove the chosen picture"
              onClick={() => {
                setPicture(null);
                if (pictureInput.current) pictureInput.current.value = "";
              }}
            >
              <X aria-hidden /> Remove
            </Button>
          </div>
        ) : (
          <Button type="button" variant="outline" className="justify-self-start" onClick={() => pictureInput.current?.click()}>
            <Camera aria-hidden /> {mode.kind === "edit" ? "Choose a new picture" : "Add a picture"}
          </Button>
        )}
      </fieldset>
      {error && (
        <StatusMessage tone="error" role="alert">
          {error}
        </StatusMessage>
      )}
      {savedWithoutPicture && (
        <StatusMessage tone="error" role="alert">
          The exercise is saved, but the picture wasn&apos;t: {savedWithoutPicture.error} You can add it later from the exercise&apos;s page.
        </StatusMessage>
      )}
      <div className="flex gap-3">
        {!savedWithoutPicture && (
          <Button type="button" variant="outline" size="lg" className="min-w-0 flex-1" onClick={onCancel}>
            {cancelLabel}
          </Button>
        )}
        <Button type="submit" size="lg" className="min-w-0 flex-[2]" disabled={pending}>
          {savedWithoutPicture ? "Continue" : pending ? "Saving…" : mode.kind === "edit" ? "Save changes" : mode.workoutId ? "Create and add" : "Create"}
        </Button>
      </div>
    </form>
  );
}
