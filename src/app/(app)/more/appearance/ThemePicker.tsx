"use client";

import { Check, Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { readTheme, subscribeTheme, writeTheme } from "@/components/theme/themeStore";
import { IconTile } from "@/components/ui/icon-tile";
import type { ThemeChoice } from "@/lib/theme";
import { cn } from "@/lib/utils";

const OPTIONS: {
  value: ThemeChoice;
  label: string;
  detail: string;
  icon: LucideIcon;
}[] = [
  {
    value: "system",
    label: "System",
    detail: "Match this phone's light or dark setting",
    icon: Monitor,
  },
  { value: "light", label: "Light", detail: "Always light", icon: Sun },
  {
    value: "dark",
    label: "Dark",
    detail: "Always dark, easier on the eyes at the gym",
    icon: Moon,
  },
];

export function ThemePicker() {
  const choice = useSyncExternalStore(subscribeTheme, readTheme, () => "system" as ThemeChoice);
  return (
    <fieldset className="grid gap-3">
      <legend className="sr-only">Theme</legend>
      {OPTIONS.map(({ value, label, detail, icon: Icon }) => {
        const on = choice === value;
        return (
          <label
            key={value}
            className={cn(
              "flex min-h-16 min-w-0 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 transition-[color,background-color,border-color,transform] duration-(--dur-fast) active:scale-[0.98]",
              "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
              on ? "border-brand bg-brand-soft" : "border-border-strong/40 bg-card hover:bg-surface-2",
            )}
          >
            <input type="radio" name="theme" value={value} checked={on} onChange={() => writeTheme(value)} className="sr-only" />
            <IconTile tone={on ? "brand" : "neutral"} className={on ? "bg-card" : undefined}>
              <Icon />
            </IconTile>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] leading-5 font-medium">{label}</span>
              <span className="block text-[13px] leading-[18px] text-muted-foreground">{detail}</span>
            </span>
            {/* The check (with the tint and border) marks the selected tile, so it is never colour alone. */}
            <Check className={cn("size-[18px] shrink-0 text-brand-text", !on && "invisible")} aria-hidden />
          </label>
        );
      })}
      <p className="text-[13px] leading-[18px] text-muted-foreground">Saved on this device only.</p>
    </fieldset>
  );
}
