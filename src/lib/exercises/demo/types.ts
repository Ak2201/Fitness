/**
 * Types for the animated exercise demos: a simple 2D figure posed by joint angles, a motion family made of keyframe
 * poses, and the shapes a frame is drawn with. Everything here is plain data so frames are deterministic and testable.
 */

/** Joint angles in degrees. All are relative to the parent segment except `lean` (the torso's tilt). */
export interface Pose {
  /** Torso tilt from upright. Side view: + leans forward (90 = face down), − leans back (−90 = lying on the back). */
  lean: number;
  /** Head tilt on the neck: + nods forward. */
  neck: number;
  /** Shoulder elevation (shrug), 0–1. */
  elev: number;
  /** Shoulder flexion (side view: 0 = arm by the side, 90 = forward, 180 = overhead; − = behind). Front view: abduction. */
  shN: number;
  shF: number;
  /** Elbow flexion: 0 = straight. */
  elN: number;
  elF: number;
  /** Wrist flexion: + curls the hand toward the forearm. */
  wrN: number;
  wrF: number;
  /** Hip flexion (side view: 0 = thigh in line with the torso, 90 = thigh forward). Front view: abduction. */
  hipN: number;
  hipF: number;
  /** Knee flexion: 0 = straight. */
  knN: number;
  knF: number;
  /** Foot tilt from flat: + points the toes down (heels up). Absolute, so planted feet stay flat as the shin moves. */
  ftN: number;
  ftF: number;
  /** Whole-body shift in view-box units (jumps, steps): + moves up / forward. Usually 0. */
  rise: number;
  dx: number;
}

export type View = "side" | "front";

/** Which point of the body stays put while the angles change (the figure is moved so it lands on the anchor point). */
export type Anchor = "toes" | "toesF" | "ankle" | "knee" | "kneeF" | "hip" | "shoulder" | "wrist" | "elbow" | "head";

export interface Keyframe {
  /** Position in the loop, 0 ≤ at < 1. */
  at: number;
  pose: Pose;
}

export type Point = { x: number; y: number };

/** Static or body-following scenery: benches, boxes, bars, machine parts. Coordinates are in the 160 × 120 view box. */
export type SceneItem =
  | { kind: "bench"; x: number; y: number; w: number; angle?: number; legs?: boolean }
  | { kind: "box"; x: number; y: number; w: number; h: number }
  | { kind: "bar"; x: number; y: number }
  | { kind: "wall"; x: number }
  | { kind: "seat"; x: number; y: number; w: number; back?: { angle: number; len: number } }
  | { kind: "pad"; at: JointName; r?: number }
  | { kind: "rails"; x: number; y1: number; y2: number; angle?: number }
  | { kind: "treadmill"; x: number; w: number }
  | { kind: "bike"; x: number; y: number }
  | { kind: "rower"; x: number; w: number }
  | { kind: "sled"; at: JointName }
  | { kind: "mat"; x: number; w: number }
  | { kind: "parallettes"; x: number; y: number }
  | { kind: "plateAt"; at: JointName; r?: number }
  | { kind: "handleAt"; at: JointName }
  | { kind: "wheelAt"; at: JointName }
  | { kind: "rope"; at: JointName; to: Point; w?: number };

/** Where a free weight sits when the exercise uses one. */
export type Hold = "hands" | "nearHand" | "back" | "front" | "chest" | "hips" | "between" | "none";

export type Equipment = "barbell" | "dumbbell" | "machine" | "cable" | "bodyweight" | "kettlebell" | "smith_machine" | "trap_bar" | "band";

export type FamilyId = string;

export interface Family {
  id: FamilyId;
  /** Short description of the movement, used in the image's accessible name ("lowers into a squat and stands up"). */
  movement: string;
  view: View;
  anchor: Anchor;
  /** Where the anchor sits in the view box. */
  at: Point;
  /** Loop length in milliseconds. */
  duration: number;
  keyframes: Keyframe[];
  /** Scenery always drawn for this family. */
  scene?: SceneItem[];
  /** Extra scenery when done on a machine (or Smith machine). */
  machine?: SceneItem[];
  /** Where a barbell, dumbbell or kettlebell goes. */
  hold: Hold;
  /** Pulley position for cable versions. */
  cableFrom?: Point;
  /** "flat" (default): feet stay level with the floor; "relative": feet follow the shins (lying, hanging). */
  feet?: "flat" | "relative";
  /** Torso length factor for the front view of a bent-over body (foreshortened). */
  torsoScale?: number;
  /** Thigh length factor for the front view of a seated body (thighs point at the viewer). */
  thighScale?: number;
  /**
   * "forward" (default): elbow flexion turns the forearm forward. "back": it turns the forearm backward, for side views
   * of arms that reach out wide and back to a bar behind the neck (a back squat), where the elbow points down and the
   * hands sit at the bar. Side view only; `reach()` does not model it.
   */
  elbowBend?: "forward" | "back";
  /** Where a cable attaches when it isn't the hands (an ankle cuff). */
  cableTo?: JointName;
  /** Form cues in our own words. */
  cues: string[];
}

export type Tone =
  | "body"
  | "bodyFar"
  | "bodyLight"
  | "skin"
  | "outline"
  | "muscle"
  | "muscleFar"
  | "muscleSoft"
  | "cushion"
  | "shadow"
  | "floor"
  | "gear"
  | "gearSoft"
  | "scene"
  | "sceneFill"
  | "ground"
  | "cable";

export type Shape =
  | { type: "line"; x1: number; y1: number; x2: number; y2: number; w: number; tone: Tone }
  | { type: "circle"; cx: number; cy: number; r: number; tone: Tone; fill: boolean; w?: number }
  | { type: "poly"; points: Point[]; tone: Tone; fill: boolean; w?: number };

export type JointName =
  | "hip"
  | "shoulder"
  | "neck"
  | "head"
  | "elbowN"
  | "wristN"
  | "handN"
  | "elbowF"
  | "wristF"
  | "handF"
  | "hipN"
  | "hipF"
  | "shoulderN"
  | "shoulderF"
  | "kneeN"
  | "ankleN"
  | "toeN"
  | "kneeF"
  | "ankleF"
  | "toeF";

export type Joints = Record<JointName, Point>;

/** What to draw for one exercise: its motion family and the gear its equipment adds. */
export interface DemoSpec {
  family: FamilyId;
  equipment: Equipment;
  /** How the family was chosen: a slug override, a name rule, the movement pattern, main muscle/tracking type, or the last resort. */
  source: "override" | "rule" | "pattern" | "muscle" | "fallback";
  /** The worked muscle, tinted on the figure (exercises.primary_muscle). Absent: nothing is tinted. */
  muscle?: string;
  /** Other muscles worked (exercises.secondary_muscles), tinted more softly. */
  otherMuscles?: readonly string[];
}
