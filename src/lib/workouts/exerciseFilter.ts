import { EQUIPMENT, MUSCLES } from "@/lib/training/library";

/** The fields the exercise picker and the Exercises page filter on. */
export interface FilterableExercise {
  slug: string;
  name: string;
  primaryMuscle: string;
  secondaryMuscles?: readonly string[];
  equipment: string;
  custom?: boolean;
  archived?: boolean;
}

export interface ExerciseFilter {
  /** Free text: every word must appear in the name, equipment or muscle. */
  query?: string;
  muscle?: string | null;
  equipment?: string | null;
  /** Count a muscle match on secondary muscles too (the library page does; the picker matches the main muscle). */
  includeSecondary?: boolean;
  /** Archived custom exercises are hidden unless asked for ("only" lists just them). */
  archived?: "hide" | "only";
  exclude?: ReadonlySet<string>;
}

const words = (s: string) => s.replace(/_/g, " ").toLowerCase();

/** Filters a list by search text, muscle AND equipment, keeping its order (best name matches first when searching). */
export function filterExercises<T extends FilterableExercise>(list: readonly T[], f: ExerciseFilter): T[] {
  const tokens = (f.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const wantArchived = f.archived === "only";
  const hits = list.filter((e) => {
    if (Boolean(e.archived) !== wantArchived) return false;
    if (f.exclude?.has(e.slug)) return false;
    if (f.equipment && e.equipment !== f.equipment) return false;
    if (f.muscle && e.primaryMuscle !== f.muscle && !(f.includeSecondary && e.secondaryMuscles?.includes(f.muscle))) return false;
    if (tokens.length) {
      const hay = `${words(e.name)} ${words(e.equipment)} ${words(e.primaryMuscle)}`;
      if (!tokens.every((t) => hay.includes(t))) return false;
    }
    return true;
  });
  if (tokens.length === 0) return hits;
  // With a search, names that start with the typed phrase come first, then names containing it; otherwise list order.
  const phrase = tokens.join(" ");
  const rank = (e: T) => {
    const name = words(e.name);
    return name.startsWith(phrase) ? 0 : name.includes(phrase) ? 1 : 2;
  };
  return hits.map((e, i) => ({ e, i, r: rank(e) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.e);
}

/** The muscles and equipment that occur in the (non-archived) list, in the library's canonical order: the filter chips. */
export function exerciseFacets(list: readonly FilterableExercise[]): { muscles: string[]; equipment: string[] } {
  const live = list.filter((e) => !e.archived);
  const m = new Set(live.map((e) => e.primaryMuscle));
  const q = new Set(live.map((e) => e.equipment));
  return { muscles: MUSCLES.filter((x) => m.has(x)), equipment: EQUIPMENT.filter((x) => q.has(x)) };
}
