"use client";

import { MapPin } from "lucide-react";
import { useId } from "react";
import { Chip, chipRowWrap } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { MAX_PLACE_LENGTH, samePlace } from "@/lib/workouts/places";

/**
 * "Where" for a workout (Phase 16): free text with your recent places as chips. Only you ever see it. Used on the
 * finish sheet and in Edit workout; the server trims it and checks 1–60 characters.
 */
export function PlaceField({
  value,
  onChange,
  recent = [],
  error,
}: {
  value: string;
  onChange: (place: string) => void;
  recent?: readonly string[];
  error?: string;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="flex items-center gap-1.5 text-sm font-medium">
        <MapPin className="size-4 text-muted-foreground" aria-hidden /> Where <span className="font-normal text-muted-foreground">(optional)</span>
      </label>
      <Input
        id={id}
        name="place"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={MAX_PLACE_LENGTH}
        autoComplete="off"
        placeholder="Home gym, hotel gym, park…"
        className="font-normal"
        aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        aria-invalid={Boolean(error) || undefined}
      />
      {recent.length > 0 && (
        <div className={chipRowWrap} role="group" aria-label="Recent places">
          {recent.map((p) => (
            <Chip key={p} selected={samePlace(p, value)} onClick={() => onChange(samePlace(p, value) ? "" : p)} className="max-w-full">
              <span className="truncate">{p}</span>
            </Chip>
          ))}
        </div>
      )}
      <span id={hintId} className="text-[13px] leading-[18px] text-muted-foreground">
        Only you see this.
      </span>
      {error && (
        <span id={errorId} className="text-[13px] leading-[18px] font-medium text-danger-text">
          {error}
        </span>
      )}
    </div>
  );
}
