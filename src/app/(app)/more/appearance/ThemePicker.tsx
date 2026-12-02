"use client";

import { Check, Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { readTheme, subscribeTheme, writeTheme } from "@/components/theme/themeStore";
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
    <fieldset className="grid gap-2">
      <legend className="sr-only">Theme</legend>
      {OPTIONS.map(({ value, label, detail, icon: Icon }) => {
        const on = choice === value;
        return (
          <label
            key={value}
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-xl border bg-card px-4 py-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
              on ? "border-brand bg-brand/5" : "hover:bg-muted/50",
            )}
          >
            <input type="radio" name="theme" value={value} checked={on} onChange={() => writeTheme(value)} className="sr-only" />
            <Icon className={cn("size-5", on ? "text-brand-text" : "text-muted-foreground")} aria-hidden />
            <span className="flex-1">
              <span className="block font-medium">{label}</span>
              <span className="block text-sm text-muted-foreground">{detail}</span>
            </span>
            {on && <Check className="size-5 text-brand-text" aria-hidden />}
          </label>
        );
      })}
      <p className="pt-1 text-sm text-muted-foreground">Saved on this device only.</p>
    </fieldset>
  );
}
