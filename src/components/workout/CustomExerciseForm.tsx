"use client";

import { useId, useState, useTransition } from "react";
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
 * Create or edit a custom exercise: name, main and other muscles, equipment, how it's measured and type. The server
 * validates everything again and works out the movement pattern itself.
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
  const [pending, start] = useTransition();
  const otherId = useId();

  const toggleSecondary = (m: Muscle) => setSecondary((s) => (s.includes(m) ? s.filter((x) => x !== m) : [...s, m]));
  const pickPrimary = (m: Muscle) => {
    setMuscle(m);
    setSecondary((s) => s.filter((x) => x !== m));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const fields = { name, primaryMuscle, secondaryMuscles: secondary, equipment, mechanic, trackingType };
    start(async () => {
      if (mode.kind === "create") {
        const r = await createCustomExercise({ ...fields, workoutId: mode.workoutId });
        if (r.ok && r.id) mode.onDone(r.id);
        else if (!r.ok) setError(r.error);
      } else {
        const r = await updateCustomExercise({ ...fields, slug: mode.exercise.slug });
        if (r.ok) mode.onDone();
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
      {error && (
        <StatusMessage tone="error" role="alert">
          {error}
        </StatusMessage>
      )}
      <div className="flex gap-3">
        <Button type="button" variant="outline" size="lg" className="min-w-0 flex-1" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button type="submit" size="lg" className="min-w-0 flex-[2]" disabled={pending}>
          {pending ? "Saving…" : mode.kind === "edit" ? "Save changes" : mode.workoutId ? "Create and add" : "Create"}
        </Button>
      </div>
    </form>
  );
}
