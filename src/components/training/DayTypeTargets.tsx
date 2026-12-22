import { Dumbbell, Moon } from "lucide-react";
import { StatGrid, StatTile } from "@/components/ui/stat";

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
      <StatGrid>
        {cards.map((c) => (
          <StatTile
            key={c.label}
            surface="card"
            icon={<c.icon aria-hidden />}
            label={c.label}
            value={c.calories.toLocaleString("en-US")}
            unit="kcal"
            hint={
              <span className="tabular-nums">
                P {proteinG} · F {fatG} · C {c.carbG} g
              </span>
            }
          />
        ))}
      </StatGrid>
      {!same && (
        <p className="text-[13px] leading-[18px] text-muted-foreground">
          More carbs on training days to fuel your sessions, fewer on rest days. Your weekly total stays the same.
        </p>
      )}
    </div>
  );
}
