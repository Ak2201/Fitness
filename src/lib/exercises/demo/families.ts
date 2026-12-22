import { even, P } from "./build";
import { LOWER } from "./families/lower";
import { OTHER } from "./families/other";
import { UPPER } from "./families/upper";
import { FLOOR_Y } from "./skeleton";
import type { Family, FamilyId } from "./types";

/** Last resort for an exercise nothing else fits: a relaxed ready stance. */
const stance: Family = {
  id: "stance",
  view: "side",
  movement: "stands tall in a ready position, breathing steadily",
  anchor: "toes",
  at: { x: 84, y: FLOOR_Y },
  duration: 3000,
  keyframes: even(P({ el: 10 }), P({ el: 14, elev: 0.3 })),
  hold: "hands",
  cues: ["Stand tall with your weight over the middle of your feet.", "Brace your middle lightly and keep your shoulders relaxed.", "Move through a range that feels comfortable and controlled."],
};

const ALL: Family[] = [...LOWER, ...UPPER, ...OTHER, stance];

export const FAMILIES: Record<FamilyId, Family> = Object.fromEntries(ALL.map((f) => [f.id, f]));
export const FAMILY_IDS: FamilyId[] = ALL.map((f) => f.id);

if (new Set(FAMILY_IDS).size !== FAMILY_IDS.length) throw new Error("duplicate demo family id");
