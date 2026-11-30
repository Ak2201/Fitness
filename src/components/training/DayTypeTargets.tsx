import { Dumbbell, Moon } from "lucide-react";

interface Props {
  training: { calories: number; carbG: number };
  rest: { calories: number; carbG: number };
  proteinG: number;
  fatG: number;
}

/** Training-day vs rest-day targets. Only carbs differ; protein and fat stay the same. */
export function DayTypeTargets({ training, rest, proteinG, fatG }: Props) {
  const same = training.calories === rest.calories;
  const cards = same
    ? [{ label: "Every day", icon: Dumbbell, ...training }]
    : [
        { label: "Training day", icon: Dumbbell, ...training },
        { label: "Rest day", icon: Moon, ...rest },
      ];

  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-2 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border bg-card p-4">
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <c.icon className="size-4" aria-hidden /> {c.label}
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {c.calories.toLocaleString("en-US")} <span className="text-sm font-normal text-muted-foreground">kcal</span>
            </p>
            <p className="mt-1 text-sm tabular-nums text-muted-foreground">
              P {proteinG} · F {fatG} · C {c.carbG} g
            </p>
          </div>
        ))}
      </div>
      {!same && (
        <p className="text-sm text-muted-foreground">
          More carbs on training days to fuel your sessions, fewer on rest days. Your weekly total stays the same.
        </p>
      )}
    </div>
  );
}
