import type { Anchor, Joints, Point, Pose, View } from "./types";

/** View box of every demo: 160 × 120, floor at y = 112. */
export const VIEW_W = 160;
export const VIEW_H = 120;
export const FLOOR_Y = 112;

/** Segment lengths in view-box units (roughly a 76-unit tall adult). */
export const SEG = {
  torso: 24,
  neck: 3,
  headR: 5,
  upperArm: 14,
  forearm: 13,
  hand: 3.5,
  thigh: 20,
  shin: 19,
  foot: 6,
  /** Front view only: half the shoulder and hip widths. */
  shoulderHalf: 7,
  hipHalf: 4,
} as const;

/**
 * Joint ranges a healthy adult reaches comfortably (degrees, relative joints). The demos stay inside these, so every
 * frame shows a movement people can actually do. Front-view shoulder and hip angles are abduction and use the same
 * ranges.
 */
export const JOINT_LIMITS = {
  neck: [-35, 45],
  elev: [0, 1],
  sh: [-75, 185],
  el: [0, 150],
  wr: [-70, 80],
  hip: [-35, 150],
  kn: [0, 155],
  ankle: [-60, 45],
} as const;

export const NEUTRAL: Pose = {
  lean: 0,
  neck: 0,
  elev: 0,
  shN: 0,
  shF: 0,
  elN: 8,
  elF: 8,
  wrN: 0,
  wrF: 0,
  hipN: 0,
  hipF: 0,
  knN: 2,
  knF: 2,
  ftN: 0,
  ftF: 0,
  rise: 0,
  dx: 0,
};

/** Shorthand used by the motion tables: `sh`, `el`, `wr`, `hip`, `kn`, `ft` set both sides unless N/F is given. */
export type PoseInput = Partial<Pose> & { sh?: number; el?: number; wr?: number; hip?: number; kn?: number; ft?: number };

export function pose(input: PoseInput, base: Pose = NEUTRAL): Pose {
  const { sh, el, wr, hip, kn, ft, ...rest } = input;
  const both: Partial<Pose> = {};
  if (sh !== undefined) Object.assign(both, { shN: sh, shF: sh });
  if (el !== undefined) Object.assign(both, { elN: el, elF: el });
  if (wr !== undefined) Object.assign(both, { wrN: wr, wrF: wr });
  if (hip !== undefined) Object.assign(both, { hipN: hip, hipF: hip });
  if (kn !== undefined) Object.assign(both, { knN: kn, knF: kn });
  if (ft !== undefined) Object.assign(both, { ftN: ft, ftF: ft });
  return { ...base, ...both, ...rest };
}

const RAD = Math.PI / 180;
/** Unit vector for an angle measured from straight down, + turning toward +x (the way the figure faces). */
export function dir(deg: number): Point {
  return { x: Math.sin(deg * RAD), y: Math.cos(deg * RAD) };
}
const add = (p: Point, len: number, deg: number): Point => {
  const d = dir(deg);
  return { x: p.x + d.x * len, y: p.y + d.y * len };
};

/** Normalises an angle to (−180, 180]. */
export function wrap180(deg: number): number {
  const a = ((((deg + 180) % 360) + 360) % 360) - 180;
  return a === -180 ? 180 : a;
}

export interface SolveOptions {
  view: View;
  /** "flat": feet stay level with the floor (standing work); "relative": feet follow the shin (lying, hanging). */
  feet: "flat" | "relative";
  torsoScale?: number;
  thighScale?: number;
  /** Side view: which way elbow flexion turns the forearm (see Family.elbowBend). */
  elbowBend?: "forward" | "back";
}

/** Absolute segment angles for a pose, side view. Exposed for the anatomical tests. */
export function sideAngles(p: Pose, feet: "flat" | "relative", elbowBend: "forward" | "back" = "forward") {
  const torso = 180 - p.lean;
  const thighN = p.hipN - p.lean;
  const thighF = p.hipF - p.lean;
  const shinN = thighN - p.knN;
  const shinF = thighF - p.knF;
  const footN = feet === "flat" ? 90 - p.ftN : shinN + 90 - p.ftN;
  const footF = feet === "flat" ? 90 - p.ftF : shinF + 90 - p.ftF;
  const upperN = p.shN - p.lean;
  const upperF = p.shF - p.lean;
  const bend = elbowBend === "back" ? -1 : 1;
  const foreN = upperN + bend * p.elN;
  const foreF = upperF + bend * p.elF;
  return { torso, thighN, thighF, shinN, shinF, footN, footF, upperN, upperF, foreN, foreF };
}

/** Ankle angle implied by a pose: + = toes toward the shin, − = toes pointed. */
export function ankleAngles(p: Pose, feet: "flat" | "relative"): { N: number; F: number } {
  const a = sideAngles(p, feet);
  return { N: wrap180(a.footN - a.shinN - 90), F: wrap180(a.footF - a.shinF - 90) };
}

/** Forward kinematics with the hip at the origin. */
export function solve(p: Pose, opts: SolveOptions): Joints {
  return opts.view === "front" ? solveFront(p, opts.torsoScale ?? 1, opts.thighScale ?? 1) : solveSide(p, opts.feet, opts.elbowBend);
}

function solveSide(p: Pose, feet: "flat" | "relative", elbowBend: "forward" | "back" = "forward"): Joints {
  const a = sideAngles(p, feet, elbowBend);
  const hip = { x: 0, y: 0 };
  const neck = add(hip, SEG.torso, a.torso);
  const shoulder = add(hip, SEG.torso - 2.5 + p.elev * 2.5, a.torso);
  const head = add(neck, SEG.neck + SEG.headR, a.torso - p.neck);
  const elbowN = add(shoulder, SEG.upperArm, a.upperN);
  const wristN = add(elbowN, SEG.forearm, a.foreN);
  const handN = add(wristN, SEG.hand, a.foreN + p.wrN);
  const elbowF = add(shoulder, SEG.upperArm, a.upperF);
  const wristF = add(elbowF, SEG.forearm, a.foreF);
  const handF = add(wristF, SEG.hand, a.foreF + p.wrF);
  const kneeN = add(hip, SEG.thigh, a.thighN);
  const ankleN = add(kneeN, SEG.shin, a.shinN);
  const toeN = add(ankleN, SEG.foot, a.footN);
  const kneeF = add(hip, SEG.thigh, a.thighF);
  const ankleF = add(kneeF, SEG.shin, a.shinF);
  const toeF = add(ankleF, SEG.foot, a.footF);
  return {
    hip,
    hipN: hip,
    hipF: hip,
    shoulder,
    shoulderN: shoulder,
    shoulderF: shoulder,
    neck,
    head,
    elbowN,
    wristN,
    handN,
    elbowF,
    wristF,
    handF,
    kneeN,
    ankleN,
    toeN,
    kneeF,
    ankleF,
    toeF,
  };
}

function solveFront(p: Pose, torsoScale: number, thighScale: number): Joints {
  const torso = 180 - p.lean;
  const hip = { x: 0, y: 0 };
  const neck = add(hip, SEG.torso * torsoScale, torso);
  const mid = add(hip, SEG.torso * torsoScale - 2.5 + p.elev * 2.5, torso);
  const shoulderN = add(mid, SEG.shoulderHalf, torso - 90);
  const shoulderF = add(mid, SEG.shoulderHalf, torso + 90);
  const hipN = add(hip, SEG.hipHalf, torso - 90);
  const hipF = add(hip, SEG.hipHalf, torso + 90);
  const head = add(neck, SEG.neck + SEG.headR, torso - p.neck);
  // +x side limbs turn one way, −x side limbs mirror them.
  const upperN = p.shN - p.lean;
  const upperF = -p.shF - p.lean;
  const foreN = upperN + p.elN;
  const foreF = upperF - p.elF;
  const elbowN = add(shoulderN, SEG.upperArm, upperN);
  const wristN = add(elbowN, SEG.forearm, foreN);
  const handN = add(wristN, SEG.hand, foreN + p.wrN);
  const elbowF = add(shoulderF, SEG.upperArm, upperF);
  const wristF = add(elbowF, SEG.forearm, foreF);
  const handF = add(wristF, SEG.hand, foreF - p.wrF);
  const thighN = p.hipN - p.lean;
  const thighF = -p.hipF - p.lean;
  const shinN = thighN - p.knN;
  const shinF = thighF + p.knF;
  const kneeN = add(hipN, SEG.thigh * thighScale, thighN);
  const ankleN = add(kneeN, SEG.shin, shinN);
  const toeN = add(ankleN, 4, shinN + 90);
  const kneeF = add(hipF, SEG.thigh * thighScale, thighF);
  const ankleF = add(kneeF, SEG.shin, shinF);
  const toeF = add(ankleF, 4, shinF - 90);
  return {
    hip,
    hipN,
    hipF,
    shoulder: mid,
    shoulderN,
    shoulderF,
    neck,
    head,
    elbowN,
    wristN,
    handN,
    elbowF,
    wristF,
    handF,
    kneeN,
    ankleN,
    toeN,
    kneeF,
    ankleF,
    toeF,
  };
}

/** The joint that stays fixed for each anchor. In the front view the stance foot is the −x one. */
export function anchorPoint(j: Joints, anchor: Anchor, view: View): Point {
  switch (anchor) {
    case "toes":
      return view === "front" ? j.ankleF : j.toeN;
    case "toesF":
      return view === "front" ? j.ankleN : j.toeF;
    case "kneeF":
      return j.kneeF;
    case "ankle":
      return view === "front" ? j.ankleF : j.ankleN;
    case "knee":
      return j.kneeN;
    case "hip":
      return j.hip;
    case "shoulder":
      return j.neck;
    case "wrist":
      return j.wristN;
    case "elbow":
      return j.elbowN;
    case "head":
      return j.head;
  }
}

/** Moves every joint so the anchor lands on `at`, rounding to 2 decimals so server and browser output match. */
export function place(j: Joints, anchor: Anchor, view: View, at: Point): Joints {
  const a = anchorPoint(j, anchor, view);
  const dx = at.x - a.x;
  const dy = at.y - a.y;
  const out = {} as Joints;
  for (const k of Object.keys(j) as (keyof Joints)[]) out[k] = { x: round(j[k].x + dx), y: round(j[k].y + dy) };
  return out;
}

export function round(n: number): number {
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
}
