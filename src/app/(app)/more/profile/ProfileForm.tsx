"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TriangleAlert, UserRound } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { IconTile } from "@/components/ui/icon-tile";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { segmentedItem, segmentedList } from "@/components/ui/segmented";
import { StatusMessage } from "@/components/ui/status";
import { cn } from "@/lib/utils";
import { bodyDetailsChanged, cmToFeetInches, isUnder18, type ProfileValues } from "@/lib/validation/profile";
import { caption, cardSection, fieldErrorText, insetBlock } from "../styles";
import { saveProfile } from "./actions";

type HeightUnit = "cm" | "ftin";

/** A unit shown inside the right edge of its field. */
const suffix = "pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-muted-foreground";

const toNum = (s: string) => (s.trim() === "" ? Number.NaN : Number(s));

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T | ""; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className={segmentedList} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={segmentedItem(value === o.value)}
        >
          <span className="truncate">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

function FieldError({ id, text }: { id: string; text?: string }) {
  if (!text) return null;
  return (
    <p id={id} role="alert" className={fieldErrorText}>
      {text}
    </p>
  );
}

/** Name, date of birth, sex and height. Height is typed in cm or feet + inches and stored as cm by the server. */
export function ProfileForm({ initial, today, preferFeet }: { initial: ProfileValues; today: string; preferFeet: boolean }) {
  const router = useRouter();
  const [saved, setSaved] = useState<ProfileValues>(initial);
  const [name, setName] = useState(initial.displayName ?? "");
  const [dob, setDob] = useState(initial.dateOfBirth ?? "");
  const [sex, setSex] = useState<"male" | "female" | "">(initial.sex ?? "");
  const [unit, setUnit] = useState<HeightUnit>(preferFeet ? "ftin" : "cm");
  const ftin = initial.heightCm !== null ? cmToFeetInches(initial.heightCm) : null;
  const [cm, setCm] = useState(initial.heightCm !== null ? String(initial.heightCm) : "");
  const [feet, setFeet] = useState(ftin ? String(ftin.feet) : "");
  const [inches, setInches] = useState(ftin ? String(ftin.inches) : "");
  // Until the height is edited, keep the stored cm exactly (feet + inches are rounded for display only).
  const [heightTouched, setHeightTouched] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [recalc, setRecalc] = useState(false);
  const [pending, start] = useTransition();

  const heightEmpty = unit === "cm" ? cm.trim() === "" : feet.trim() === "" && inches.trim() === "";
  const height = !heightTouched
    ? saved.heightCm === null
      ? null
      : { unit: "cm" as const, cm: saved.heightCm }
    : heightEmpty
      ? null
      : unit === "cm" ? { unit, cm: toNum(cm) } : { unit, feet: toNum(feet), inches: inches.trim() === "" ? 0 : toNum(inches) };

  // Live hints from what's typed; the server works them out again when saving.
  const under18 = isUnder18(dob || null, today);
  const draftCm = height === null ? null : height.unit === "cm" ? height.cm : (height.feet * 12 + height.inches) * 2.54;
  const bodyEdited = bodyDetailsChanged(saved, {
    displayName: null,
    dateOfBirth: dob || null,
    sex: sex || null,
    heightCm: draftCm !== null && Number.isFinite(draftCm) ? draftCm : saved.heightCm,
  });

  const switchUnit = (next: HeightUnit) => {
    if (next === unit) return;
    // Carry the typed height across so switching never loses it.
    if (next === "ftin" && Number.isFinite(toNum(cm))) {
      const f = cmToFeetInches(toNum(cm));
      setFeet(String(f.feet));
      setInches(String(f.inches));
    } else if (next === "cm" && draftCm !== null && Number.isFinite(draftCm)) {
      setCm(String(Math.round(draftCm * 10) / 10));
    }
    setUnit(next);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      setMessage(null);
      const values = { displayName: name, dateOfBirth: dob, sex: sex || null, height };
      const r = await saveProfile(values);
      if (!r.ok) {
        setErrors(r.fieldErrors ?? {});
        setMessage({ ok: false, text: r.error });
        return;
      }
      setErrors({});
      setHeightTouched(false);
      setRecalc(r.bodyChanged || recalc);
      setSaved({
        displayName: name.trim() || null,
        dateOfBirth: dob || null,
        sex: sex || null,
        heightCm: draftCm === null ? null : Math.round(draftCm * 10) / 10,
      });
      setMessage({ ok: true, text: "Saved." });
      router.refresh();
    });
  };

  const describedBy = (id: string, hint?: string) => [errors[id] ? `${id}-error` : null, hint].filter(Boolean).join(" ") || undefined;

  return (
    <section aria-labelledby="profile-title" className={cardSection}>
      <div className="flex min-w-0 items-center gap-3">
        <IconTile size="lg" tone="brand">
          <UserRound />
        </IconTile>
        <div className="min-w-0">
          <h2 id="profile-title" className="text-base font-semibold">
            About you
          </h2>
          <p className={caption}>Your plan uses your age, sex and height.</p>
        </div>
      </div>

      <form onSubmit={submit} noValidate className="grid gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="displayName">Name</Label>
          <Input
            id="displayName"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            maxLength={80}
            aria-invalid={errors.displayName ? true : undefined}
            aria-describedby={describedBy("displayName")}
          />
          <FieldError id="displayName-error" text={errors.displayName} />
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="dateOfBirth">Date of birth</Label>
          <Input
            id="dateOfBirth"
            type="date"
            value={dob}
            max={today}
            onChange={(e) => setDob(e.target.value)}
            autoComplete="bday"
            aria-invalid={errors.dateOfBirth ? true : undefined}
            aria-describedby={describedBy("dateOfBirth", under18 ? "under18-note" : undefined)}
          />
          <FieldError id="dateOfBirth-error" text={errors.dateOfBirth} />
          {under18 && (
            <Alert id="under18-note" variant="warning" role={undefined}>
              <TriangleAlert aria-hidden />
              <AlertDescription className="text-foreground">
                <p>
                  You&apos;re under 18. Calorie and training targets here are made for adults. Please check them with a parent, doctor or coach.
                  This is not medical advice.
                </p>
              </AlertDescription>
            </Alert>
          )}
        </div>

        <fieldset className="grid gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Sex</legend>
          <Segmented
            label="Sex"
            value={sex}
            onChange={setSex}
            options={[
              { value: "male", label: "Male" },
              { value: "female", label: "Female" },
            ]}
          />
          <FieldError id="sex-error" text={errors.sex} />
        </fieldset>

        <fieldset className="grid gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Height</legend>
          <Segmented
            label="Height unit"
            value={unit}
            onChange={switchUnit}
            options={[
              { value: "cm", label: "cm" },
              { value: "ftin", label: "ft / in" },
            ]}
          />
          {unit === "cm" ? (
            <div className="grid gap-1.5">
              <Label htmlFor="heightCm" className="sr-only">
                Height in centimetres
              </Label>
              <div className="relative">
                <Input
                  id="heightCm"
                  inputMode="decimal"
                  value={cm}
                  onChange={(e) => {
                    setHeightTouched(true);
                    setCm(e.target.value);
                  }}
                  className="pr-12"
                  aria-invalid={errors.height ? true : undefined}
                  aria-describedby={describedBy("height")}
                />
                <span className={suffix}>cm</span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
              <div className="relative min-w-0">
                <Label htmlFor="heightFeet" className="sr-only">
                  Feet
                </Label>
                <Input
                  id="heightFeet"
                  inputMode="numeric"
                  value={feet}
                  onChange={(e) => {
                    setHeightTouched(true);
                    setFeet(e.target.value);
                  }}
                  className="pr-10"
                  aria-invalid={errors.height ? true : undefined}
                  aria-describedby={describedBy("height")}
                />
                <span className={suffix}>ft</span>
              </div>
              <div className="relative min-w-0">
                <Label htmlFor="heightInches" className="sr-only">
                  Inches
                </Label>
                <Input
                  id="heightInches"
                  inputMode="decimal"
                  value={inches}
                  onChange={(e) => {
                    setHeightTouched(true);
                    setInches(e.target.value);
                  }}
                  className="pr-10"
                  aria-invalid={errors.height ? true : undefined}
                  aria-describedby={describedBy("height")}
                />
                <span className={suffix}>in</span>
              </div>
            </div>
          )}
          <FieldError id="height-error" text={errors.height} />
          <p className={caption}>Saved in cm. This doesn&apos;t change your workout units.</p>
        </fieldset>

        {(bodyEdited || recalc) && (
          <div role="note" className={cn(insetBlock, "text-sm")}>
            <p>
              Your targets use these.{" "}
              <Link href="/onboarding" className="font-medium text-brand-text underline underline-offset-2">
                Update my plan
              </Link>{" "}
              to recalculate.
            </p>
            <p className={cn(caption, "mt-1")}>This is not medical advice.</p>
          </div>
        )}

        {message && (
          <StatusMessage tone={message.ok ? "success" : "error"} role={message.ok ? "status" : "alert"}>
            {message.text}
          </StatusMessage>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? "Saving…" : "Save profile"}
        </Button>
      </form>
    </section>
  );
}
