import { FAMILIES } from "./families";
import { dir, FLOOR_Y, place, round, SEG, solve, VIEW_H, VIEW_W } from "./skeleton";
import type { DemoSpec, Equipment, Family, Joints, Point, Pose, SceneItem, Shape, Tone } from "./types";

/** Smooth start and stop between two key poses (sine in-out): 0 → 0, 1 → 1. */
export function easeInOut(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  return round((-(Math.cos(Math.PI * u) - 1) / 2) * 1e6) / 1e6;
}

const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

/** Loop position in [0, 1). */
function loop(t: number): number {
  const x = t % 1;
  return x < 0 ? x + 1 : x;
}

/** The pose at loop position t: eased between the surrounding keyframes, wrapping from the last back to the first. */
export function poseAt(f: Family, t: number): Pose {
  const x = loop(t);
  const ks = f.keyframes;
  let i = ks.length - 1;
  for (let k = 0; k < ks.length; k++) if (ks[k].at <= x) i = k;
  const a = ks[i];
  const b = ks[(i + 1) % ks.length];
  const end = i + 1 < ks.length ? b.at : 1;
  const span = end - a.at;
  if (x === a.at || span <= 0) return a.pose;
  const u = easeInOut((x - a.at) / span);
  const out = {} as Pose;
  for (const key of Object.keys(a.pose) as (keyof Pose)[]) out[key] = round(lerp(a.pose[key], b.pose[key], u) * 1000) / 1000;
  return out;
}

/** The key pose shown when motion is reduced: the working position (second keyframe). */
export function STILL_AT(f: Family): number {
  return f.keyframes[Math.min(1, f.keyframes.length - 1)].at;
}

export function familyOf(spec: Pick<DemoSpec, "family">): Family {
  return FAMILIES[spec.family] ?? FAMILIES.stance;
}

export interface DemoFrame {
  joints: Joints;
  shapes: Shape[];
}

/** Everything to draw at loop position t. Pure and deterministic: the same spec and t always give the same shapes. */
export function frame(spec: DemoSpec, t: number): DemoFrame {
  const f = familyOf(spec);
  const p = poseAt(f, t);
  const joints = place(
    solve(p, { view: f.view, feet: f.feet ?? "flat", torsoScale: f.torsoScale, thighScale: f.thighScale, elbowBend: f.elbowBend }),
    f.anchor,
    f.view,
    { x: f.at.x + p.dx, y: f.at.y - p.rise },
  );
  const shapes: Shape[] = [];
  const machine = spec.equipment === "machine" || spec.equipment === "smith_machine";
  for (const s of f.scene ?? []) drawScene(shapes, s, joints);
  if (machine) for (const s of f.machine ?? []) drawScene(shapes, s, joints);
  shapes.unshift(
    poly(
      [
        { x: 0, y: FLOOR_Y },
        { x: VIEW_W, y: FLOOR_Y },
        { x: VIEW_W, y: VIEW_H },
        { x: 0, y: VIEW_H },
      ],
      "floor",
    ),
  );
  shapes.push(line({ x: 4, y: FLOOR_Y }, { x: 156, y: FLOOR_Y }, 1.5, "ground"));
  drawShadow(shapes, joints);
  drawFigure(shapes, joints, f, spec.muscle, spec.otherMuscles);
  drawGear(shapes, joints, f, spec.equipment);
  return { joints, shapes: shapes.map(roundShape) };
}

const line = (a: Point, b: Point, w: number, tone: Tone): Shape => ({ type: "line", x1: a.x, y1: a.y, x2: b.x, y2: b.y, w, tone });
const circle = (c: Point, r: number, tone: Tone, fill = true, w?: number): Shape => ({ type: "circle", cx: c.x, cy: c.y, r, tone, fill, ...(w ? { w } : {}) });
const poly = (points: Point[], tone: Tone, fill = true, w?: number): Shape => ({ type: "poly", points, tone, fill, ...(w ? { w } : {}) });
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const offset = (p: Point, dx: number, dy: number): Point => ({ x: p.x + dx, y: p.y + dy });

function roundShape(s: Shape): Shape {
  if (s.type === "line") return { ...s, x1: round(s.x1), y1: round(s.y1), x2: round(s.x2), y2: round(s.y2) };
  if (s.type === "circle") return { ...s, cx: round(s.cx), cy: round(s.cy) };
  return { ...s, points: s.points.map((q) => ({ x: round(q.x), y: round(q.y) })) };
}

// ---- The figure (Phase 18): rounded body parts with an outline, the worked muscle tinted. ----

const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const along = (a: Point, d: Point, k: number): Point => ({ x: a.x + d.x * k, y: a.y + d.y * k });
function unit(v: Point): Point {
  const l = Math.hypot(v.x, v.y);
  return l < 1e-6 ? { x: 0, y: 0 } : { x: v.x / l, y: v.y / l };
}
const lerpPt = (a: Point, b: Point, k: number): Point => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

/** A limb segment: a tapered band with round ends (so bent joints stay round). */
function limb(out: Shape[], a: Point, b: Point, wa: number, wb: number, tone: Tone) {
  const d = unit(sub(b, a));
  const n = { x: -d.y, y: d.x };
  out.push(circle(a, wa / 2, tone), circle(b, wb / 2, tone));
  if (d.x !== 0 || d.y !== 0) out.push(poly([along(a, n, wa / 2), along(b, n, wb / 2), along(b, n, -wb / 2), along(a, n, -wa / 2)], tone));
}
/**
 * One side of a limb segment, from just off its centre line to near its edge: a muscle on the front (+1) or back (−1).
 * Limbs run from the body outwards, so "front" is the segment direction turned a quarter towards the face.
 */
function limbSide(out: Shape[], a: Point, b: Point, wa: number, wb: number, side: 1 | -1, tone: Tone, from = 0, to = 1) {
  const d = unit(sub(b, a));
  if (d.x === 0 && d.y === 0) return;
  const n = { x: d.y * side, y: -d.x * side };
  out.push(lens(a, b, n, (k) => (wa + (wb - wa) * k) / 2, from, to, 0.5, 0.36, tone));
}
/** A soft highlight along the lit (front, upper) side of a near limb, for a rounder look. */
function limbLight(out: Shape[], a: Point, b: Point, wa: number, wb: number, side: 1 | -1) {
  const d = unit(sub(b, a));
  if (d.x === 0 && d.y === 0) return;
  const n = { x: d.y * side, y: -d.x * side };
  out.push(lens(a, b, n, (k) => (wa + (wb - wa) * k) / 2, 0.1, 0.9, 0.42, 0.3, "bodyLight"));
}
/**
 * A muscle belly: a lens between two points along a centre line, sitting off it towards `n`. `half(k)` is the body
 * part's half-width at k (0–1 along the line); the lens sits at `at` × half-width and is `thick` × half-width thick.
 */
function lens(a: Point, b: Point, n: Point, half: (k: number) => number, from: number, to: number, at: number, thick: number, tone: Tone): Shape {
  const ks = Array.from({ length: 9 }, (_, i) => from + ((to - from) * i) / 8);
  const bulge = (i: number) => Math.sin((Math.PI * i) / 8) ** 0.7;
  const outer = ks.map((k, i) => along(lerpPt(a, b, k), n, half(k) * (at + thick * bulge(i) * 0.9)));
  const inner = ks.map((k, i) => along(lerpPt(a, b, k), n, half(k) * (at - thick * bulge(i) * 0.6))).reverse();
  return poly([...outer, ...inner], tone);
}

/** Limb widths at each end (view-box units, for a figure about 76 tall). */
const W = { thigh: [7.4, 5.2], shin: [5.2, 3.5], upperArm: [4.6, 3.7], forearm: [3.7, 2.8], hand: [2.7, 2.3], foot: [3.3, 2.5], neck: [3.4, 3.4] } as const;
const OUTLINE = 1.3;

/** Torso half-widths (front, back) along the spine from the hips (0) to the shoulders (1), side view. */
const TORSO_SIDE: readonly [number, number, number][] = [
  [0, 4.0, 4.8],
  [0.2, 3.8, 5.1],
  [0.45, 3.6, 3.9],
  [0.75, 5.1, 4.3],
  [0.92, 4.2, 3.9],
  [1.02, 3.0, 3.1],
  [1.1, 1.9, 2.0],
];
/** Torso half-width along the spine, front view, from hip width (0) to shoulder width (1). */
function torsoFrontHalf(t: number, hipHalf: number, shoulderHalf: number): number {
  if (t <= 0.45) return hipHalf + (5.2 - hipHalf) * (t / 0.45);
  if (t <= 0.8) return 5.2 + (shoulderHalf - 5.2) * ((t - 0.45) / 0.35);
  return shoulderHalf;
}

type Side = "N" | "F";
type TorsoFrame = { hip: Point; up: Point; len: number; n: Point };
function torsoFrame(j: Joints): TorsoFrame {
  const v = sub(j.shoulder, j.hip);
  const up = unit(v);
  // Side view: the chest side (the spine turned a quarter towards the face). Front view: to the figure's right.
  return { hip: j.hip, up, len: Math.hypot(v.x, v.y), n: { x: -up.y, y: up.x } };
}
const spineAt = (tf: TorsoFrame, t: number): Point => along(tf.hip, tf.up, tf.len * t);

function torsoSideOutline(tf: TorsoFrame, grow: number): Point[] {
  const front = TORSO_SIDE.map(([t, f]) => along(spineAt(tf, t), tf.n, f + grow));
  const back = TORSO_SIDE.map(([t, , b]) => along(spineAt(tf, t), tf.n, -(b + grow))).reverse();
  return [...front, ...back];
}
/** Half-widths interpolated from the side profile. */
function sideWidths(t: number): [number, number] {
  for (let i = 1; i < TORSO_SIDE.length; i++) {
    const [t1, f1, b1] = TORSO_SIDE[i];
    const [t0, f0, b0] = TORSO_SIDE[i - 1];
    if (t <= t1) {
      const k = (t - t0) / (t1 - t0);
      return [f0 + (f1 - f0) * k, b0 + (b1 - b0) * k];
    }
  }
  return [TORSO_SIDE[TORSO_SIDE.length - 1][1], TORSO_SIDE[TORSO_SIDE.length - 1][2]];
}
/** A muscle zone on the torso, side view: chest side (+1) or back (−1), between two points along the spine. */
function torsoZoneSide(out: Shape[], tf: TorsoFrame, side: 1 | -1, t0: number, t1: number, tone: Tone) {
  const n = { x: tf.n.x * side, y: tf.n.y * side };
  out.push(lens(tf.hip, spineAt(tf, 1), n, (k) => sideWidths(k)[side === 1 ? 0 : 1], t0, t1, 0.52, 0.42, tone));
}
/** A muscle zone on the torso, front view: a band across the body between two points along the spine. */
function torsoZoneFront(out: Shape[], tf: TorsoFrame, t0: number, t1: number, hipHalf: number, shoulderHalf: number, widthK: number, tone: Tone) {
  const ts = [0, 0.25, 0.5, 0.75, 1].map((k) => t0 + (t1 - t0) * k);
  const right = ts.map((t) => along(spineAt(tf, t), tf.n, torsoFrontHalf(t, hipHalf, shoulderHalf) * widthK));
  const left = ts.map((t) => along(spineAt(tf, t), tf.n, -torsoFrontHalf(t, hipHalf, shoulderHalf) * widthK)).reverse();
  out.push(poly([...right, ...left], tone));
}

/** Which parts a worked muscle tints. */
type MuscleSpot =
  | { on: "thigh" | "shin" | "upperArm" | "forearm"; side: 1 | -1 | 0; from?: number; to?: number }
  | { on: "torso"; side: 1 | -1; t0: number; t1: number; frontK?: number }
  | { on: "shoulder" };
const MUSCLE_SPOTS: Record<string, MuscleSpot[]> = {
  quads: [{ on: "thigh", side: 1 }],
  hamstrings: [{ on: "thigh", side: -1 }],
  glutes: [
    { on: "torso", side: -1, t0: 0, t1: 0.26 },
    { on: "thigh", side: -1, from: 0, to: 0.35 },
  ],
  calves: [{ on: "shin", side: -1, from: 0.05, to: 0.6 }],
  chest: [{ on: "torso", side: 1, t0: 0.6, t1: 0.93, frontK: 0.82 }],
  abs: [{ on: "torso", side: 1, t0: 0.1, t1: 0.6, frontK: 0.42 }],
  back: [{ on: "torso", side: -1, t0: 0.4, t1: 0.9 }],
  lats: [{ on: "torso", side: -1, t0: 0.35, t1: 0.8 }],
  lower_back: [{ on: "torso", side: -1, t0: 0.12, t1: 0.42 }],
  traps: [{ on: "torso", side: -1, t0: 0.8, t1: 1 }],
  shoulders: [{ on: "shoulder" }],
  rear_delts: [{ on: "shoulder" }],
  biceps: [{ on: "upperArm", side: 1, from: 0.12, to: 0.9 }],
  triceps: [{ on: "upperArm", side: -1, from: 0.12, to: 0.9 }],
  forearms: [{ on: "forearm", side: 0 }],
};

const LIMB_POINTS = {
  thigh: (j: Joints, s: Side): [Point, Point] => [j[`hip${s}`], j[`knee${s}`]],
  shin: (j: Joints, s: Side): [Point, Point] => [j[`knee${s}`], j[`ankle${s}`]],
  upperArm: (j: Joints, s: Side): [Point, Point] => [j[`shoulder${s}`], j[`elbow${s}`]],
  forearm: (j: Joints, s: Side): [Point, Point] => [j[`elbow${s}`], j[`wrist${s}`]],
};

function legShapes(out: Shape[], j: Joints, s: Side, grow: number, tone: Tone) {
  const g = grow;
  limb(out, j[`hip${s}`], j[`knee${s}`], W.thigh[0] + g, W.thigh[1] + g, tone);
  limb(out, j[`knee${s}`], j[`ankle${s}`], W.shin[0] + g, W.shin[1] + g, tone);
  limb(out, j[`ankle${s}`], j[`toe${s}`], W.foot[0] + g, W.foot[1] + g, tone);
}
function armShapes(out: Shape[], j: Joints, s: Side, grow: number, tone: Tone) {
  const g = grow;
  limb(out, j[`shoulder${s}`], j[`elbow${s}`], W.upperArm[0] + g, W.upperArm[1] + g, tone);
  limb(out, j[`elbow${s}`], j[`wrist${s}`], W.forearm[0] + g, W.forearm[1] + g, tone);
  limb(out, j[`wrist${s}`], j[`hand${s}`], W.hand[0] + g, W.hand[1] + g, tone);
}
function limbMuscle(out: Shape[], j: Joints, s: Side, which: "legs" | "arms", spots: MuscleSpot[], tone: Tone, front: boolean) {
  for (const spot of spots) {
    if (spot.on === "torso" || spot.on === "shoulder") continue;
    if ((which === "legs") !== (spot.on === "thigh" || spot.on === "shin")) continue;
    const [a, b] = LIMB_POINTS[spot.on](j, s);
    const [wa, wb] = W[spot.on];
    // Front view: limbs face the viewer, so the whole segment is tinted.
    if (front || spot.side === 0) {
      const from = lerpPt(a, b, spot.from ?? 0.08);
      const to = lerpPt(a, b, spot.to ?? 0.92);
      limb(out, from, to, wa * 0.62, wb * 0.62, tone);
    } else limbSide(out, a, b, wa, wb, spot.side, tone, spot.from, spot.to);
  }
}

function drawFigure(out: Shape[], j: Joints, f: Family, muscle?: string, others: readonly string[] = []) {
  const main = (muscle && MUSCLE_SPOTS[muscle]) || [];
  // Other muscles worked get a softer tint, under the main one (and never repeat it).
  const soft = others.filter((m) => m !== muscle).flatMap((m) => MUSCLE_SPOTS[m] ?? []);
  const tints: [MuscleSpot[], Tone, Tone][] = [
    [soft, "muscleSoft", "muscleSoft"],
    [main, "muscle", "muscleFar"],
  ];
  const tf = torsoFrame(j);
  const layer = (draw: (grow: number, tone: Tone) => void, tone: Tone) => {
    draw(OUTLINE, "outline");
    draw(0, tone);
  };
  const limbTints = (s: Side, which: "legs" | "arms", front: boolean, far: boolean) => {
    for (const [spots, near, farTone] of tints) limbMuscle(out, j, s, which, spots, far ? farTone : near, front);
  };

  if (f.view === "front") {
    const hipHalf = Math.hypot(j.hipN.x - j.hipF.x, j.hipN.y - j.hipF.y) / 2 + 2.6;
    const shoulderHalf = Math.hypot(j.shoulderN.x - j.shoulderF.x, j.shoulderN.y - j.shoulderF.y) / 2 + 1.6;
    const torso = (grow: number): Point[] => {
      const ts = [0, 0.2, 0.45, 0.65, 0.85, 1];
      const r = ts.map((t) => along(spineAt(tf, t), tf.n, torsoFrontHalf(t, hipHalf, shoulderHalf) + grow));
      const l = ts.map((t) => along(spineAt(tf, t), tf.n, -(torsoFrontHalf(t, hipHalf, shoulderHalf) + grow))).reverse();
      return [...r, ...l];
    };
    for (const s of ["F", "N"] as const) {
      layer((g, tone) => legShapes(out, j, s, g, tone), "body");
      limbTints(s, "legs", true, false);
    }
    layer((g, tone) => {
      limb(out, j.shoulder, j.head, W.neck[0] + g, W.neck[1] + g, tone);
      out.push(poly(torso(g / 2), tone));
      out.push(circle(j.shoulderN, 2.6 + g / 2, tone), circle(j.shoulderF, 2.6 + g / 2, tone));
      out.push(circle(j.head, SEG.headR + g / 2, tone === "outline" ? "outline" : "skin"));
    }, "body");
    out.push(lens(spineAt(tf, 0), spineAt(tf, 1), tf.n, (t) => torsoFrontHalf(t, hipHalf, shoulderHalf), 0.1, 0.9, -0.45, 0.3, "bodyLight"));
    for (const [spots, tone] of tints) {
      for (const spot of spots) {
        if (spot.on === "torso" && spot.side === 1) torsoZoneFront(out, tf, spot.t0, spot.t1, hipHalf, shoulderHalf, spot.frontK ?? 0.8, tone);
        else if (spot.on === "torso" && spot.t0 >= 0.75) {
          // Traps from the front: from the neck out towards each shoulder.
          for (const sh of [j.shoulderN, j.shoulderF]) limb(out, lerpPt(j.shoulder, sh, 0.2), lerpPt(j.shoulder, sh, 0.8), 2.0, 1.2, tone);
        } else if (spot.on === "torso") {
          // Back muscles (lats, upper and lower back, glutes) show at the sides of the body from the front.
          const half = (t: number) => torsoFrontHalf(t, hipHalf, shoulderHalf);
          const from = Math.max(spot.t0, 0.06);
          const to = Math.min(spot.t1, 0.85);
          out.push(lens(spineAt(tf, 0), spineAt(tf, 1), tf.n, half, from, to, 0.78, 0.2, tone));
          out.push(lens(spineAt(tf, 0), spineAt(tf, 1), { x: -tf.n.x, y: -tf.n.y }, half, from, to, 0.78, 0.2, tone));
        }
      }
    }
    for (const s of ["F", "N"] as const) {
      layer((g, tone) => armShapes(out, j, s, g, tone), "body");
      limbTints(s, "arms", true, false);
      for (const [spots, tone] of tints) if (spots.some((p) => p.on === "shoulder")) deltoid(out, j, s, tone);
    }
    return;
  }

  // Side view, back to front: far leg, far arm, torso and head, near leg, near arm.
  layer((g, tone) => legShapes(out, j, "F", g, tone), "bodyFar");
  limbTints("F", "legs", false, true);
  layer((g, tone) => armShapes(out, j, "F", g, tone), "bodyFar");
  limbTints("F", "arms", false, true);
  layer((g, tone) => {
    limb(out, j.shoulder, j.head, W.neck[0] + g, W.neck[1] + g, tone);
    out.push(poly(torsoSideOutline(tf, g / 2), tone));
    out.push(circle(j.hip, 4.1 + g / 2, tone), circle(j.shoulder, 3.5 + g / 2, tone));
    out.push(circle(j.head, SEG.headR + g / 2, tone === "outline" ? "outline" : "skin"));
  }, "body");
  out.push(lens(tf.hip, spineAt(tf, 1), tf.n, (k) => sideWidths(k)[0], 0.08, 0.92, 0.5, 0.32, "bodyLight"));
  for (const [spots, tone] of tints) for (const spot of spots) if (spot.on === "torso") torsoZoneSide(out, tf, spot.side, spot.t0, spot.t1, tone);
  layer((g, tone) => legShapes(out, j, "N", g, tone), "body");
  limbLight(out, j.hipN, j.kneeN, W.thigh[0], W.thigh[1], 1);
  limbLight(out, j.kneeN, j.ankleN, W.shin[0], W.shin[1], 1);
  limbTints("N", "legs", false, false);
  layer((g, tone) => armShapes(out, j, "N", g, tone), "body");
  limbLight(out, j.shoulderN, j.elbowN, W.upperArm[0], W.upperArm[1], 1);
  limbLight(out, j.elbowN, j.wristN, W.forearm[0], W.forearm[1], 1);
  for (const [spots, tone] of tints) if (spots.some((s) => s.on === "shoulder")) deltoid(out, j, "N", tone);
  limbTints("N", "arms", false, false);
}

/** The shoulder muscle: a cap over the top of the upper arm. */
function deltoid(out: Shape[], j: Joints, s: Side, tone: Tone) {
  const a = j[`shoulder${s}`];
  const b = j[`elbow${s}`];
  limb(out, lerpPt(a, b, 0.02), lerpPt(a, b, 0.32), W.upperArm[0] * 0.78, W.upperArm[0] * 0.5, tone);
}

/** A soft shadow under the figure when it is near the floor. */
function drawShadow(out: Shape[], j: Joints) {
  const pts = Object.values(j);
  const low = pts.filter((p) => p.y > FLOOR_Y - 26);
  if (!low.length) return;
  const minX = Math.min(...low.map((p) => p.x));
  const maxX = Math.max(...low.map((p) => p.x));
  const cx = (minX + maxX) / 2;
  const rx = (maxX - minX) / 2 + 5;
  const ry = 2.2;
  out.push(
    poly(
      Array.from({ length: 18 }, (_, i) => ({ x: cx + rx * Math.cos((i / 18) * 2 * Math.PI), y: FLOOR_Y + ry * Math.sin((i / 18) * 2 * Math.PI) })),
      "shadow",
    ),
  );
}

const grip = (j: Joints, side: "N" | "F"): Point => mid(j[`wrist${side}`], j[`hand${side}`]);

function plate(out: Shape[], c: Point, r = 8) {
  out.push(circle(c, r, "gearSoft"), circle(c, r, "gear", false, 1.5), circle(c, r * 0.62, "gear", false, 0.8), circle(c, 1.6, "gear"));
}
/** A dumbbell seen end-on: a round head with a rim and the handle's end. */
function dumbbell(out: Shape[], c: Point, soft = false) {
  out.push(circle(c, 3.4, soft ? "gearSoft" : "gear"), circle(c, 2.1, soft ? "gear" : "gearSoft", false, 0.7), circle(c, 0.8, soft ? "gear" : "gearSoft"));
}
function kettlebell(out: Shape[], c: Point) {
  out.push(circle(offset(c, 0, 2.2), 2, "gear", false, 1.2), circle(offset(c, 0, 6), 4.2, "gear"));
}

function drawGear(out: Shape[], j: Joints, f: Family, eq: Equipment) {
  if (f.hold === "none" && eq !== "cable" && eq !== "band") return;
  const front = f.view === "front";
  const gN = grip(j, "N");
  const gF = grip(j, "F");
  const both = mid(gN, gF);
  const bar = eq === "barbell" || eq === "smith_machine" || eq === "trap_bar";

  if (eq === "cable" || eq === "band") {
    const from = f.cableFrom ?? { x: Math.min(150, gN.x + 40), y: FLOOR_Y - 6 };
    const to = f.cableTo ? j[f.cableTo] : gN;
    out.push(line(from, to, 1.2, eq === "band" ? "gearSoft" : "cable"));
    if (front && f.hold !== "nearHand" && !f.cableTo) out.push(line({ x: VIEW_MIRROR(from.x), y: from.y }, gF, 1.2, "cable"));
    if (eq === "cable") out.push(circle(from, 2.6, "scene", false, 1.5));
    out.push(circle(to, 2, "gear"));
    return;
  }
  if (eq === "machine" || eq === "bodyweight") {
    if (eq === "machine" && !(f.machine && f.machine.length) && f.hold !== "none") {
      out.push(circle(gN, 2.2, "gear"));
    }
    return;
  }
  if (bar) {
    const at =
      f.hold === "back" && !front ? backBar(j) : f.hold === "front" ? offset(j.shoulder, 4, -1) : f.hold === "hips" ? offset(j.hip, 1, -5) : front ? both : gN;
    if (eq === "smith_machine") out.push(line({ x: at.x, y: 6 }, { x: at.x, y: FLOOR_Y }, 1, "scene"));
    if (front) {
      const l = { x: at.x - 22, y: at.y };
      const r = { x: at.x + 22, y: at.y };
      out.push(line(l, r, 2, "gear"), line(offset(l, 0, -7), offset(l, 0, 7), 4, "gear"), line(offset(r, 0, -7), offset(r, 0, 7), 4, "gear"));
    } else plate(out, at, eq === "trap_bar" ? 7.5 : 8);
    return;
  }
  // Dumbbell or kettlebell.
  const drawOne = (c: Point, soft = false) => (eq === "kettlebell" ? kettlebell(out, c) : dumbbell(out, c, soft));
  switch (f.hold) {
    case "chest":
    case "between":
      drawOne(front ? both : gN);
      return;
    case "hips":
      drawOne(offset(j.hip, 1, -4));
      return;
    case "back":
    case "front":
      drawOne(offset(j.shoulder, f.hold === "back" ? -3 : 4, -1));
      return;
    case "nearHand":
      drawOne(gN);
      return;
    default:
      drawOne(gF, !front);
      drawOne(gN);
  }
}

/**
 * Side view: where a bar on the upper back sits. Behind the neck, on the shoulders: the shoulder point moved straight
 * back from the spine (square to the torso, so it stays on the back as the body leans).
 */
export function backBar(j: Joints): Point {
  const dx = j.neck.x - j.hip.x;
  const dy = j.neck.y - j.hip.y;
  const len = Math.hypot(dx, dy) || 1;
  // Unit vector along the torso is (dx, dy) / len; turning it a quarter toward the back gives (dy, −dx) / len.
  return { x: j.shoulder.x + (BACK_BAR_DEPTH * dy) / len, y: j.shoulder.y - (BACK_BAR_DEPTH * dx) / len };
}
const BACK_BAR_DEPTH = 5;

/** The mirrored pulley for two-handed cable moves in the front view. */
function VIEW_MIRROR(x: number): number {
  return 160 - x;
}

function drawScene(out: Shape[], s: SceneItem, j: Joints) {
  switch (s.kind) {
    case "bench": {
      const a = s.angle ?? 0;
      const end = { x: s.x + s.w * Math.cos((a * Math.PI) / 180), y: s.y - s.w * Math.sin((a * Math.PI) / 180) };
      out.push(line({ x: s.x, y: s.y }, end, 5.4, "outline"), line({ x: s.x, y: s.y }, end, 3.6, "cushion"));
      if (s.legs !== false) {
        const low = s.y >= end.y ? { x: s.x, y: s.y } : end;
        const leg1 = { x: s.x + 3, y: s.y + 2 };
        out.push(line(leg1, { x: leg1.x, y: FLOOR_Y }, 2, "scene"));
        const leg2 = a === 0 ? { x: end.x - 3, y: end.y + 2 } : mid({ x: s.x, y: s.y }, end);
        out.push(line(leg2, { x: leg2.x, y: FLOOR_Y }, 2, "scene"));
        void low;
      }
      return;
    }
    case "box":
      out.push(
        poly(
          [
            { x: s.x, y: s.y },
            { x: s.x + s.w, y: s.y },
            { x: s.x + s.w, y: s.y + s.h },
            { x: s.x, y: s.y + s.h },
          ],
          "sceneFill",
        ),
      );
      return;
    case "bar":
      out.push(line({ x: s.x, y: s.y }, { x: s.x, y: 2 }, 1.5, "scene"), circle({ x: s.x, y: s.y }, 2, "scene"));
      return;
    case "wall":
      out.push(line({ x: s.x, y: 4 }, { x: s.x, y: FLOOR_Y }, 3, "sceneFill"));
      return;
    case "seat": {
      out.push(line({ x: s.x + s.w / 2, y: s.y + 2 }, { x: s.x + s.w / 2, y: FLOOR_Y }, 2, "scene"));
      out.push(line({ x: s.x, y: s.y }, { x: s.x + s.w, y: s.y }, 5.4, "outline"), line({ x: s.x, y: s.y }, { x: s.x + s.w, y: s.y }, 3.6, "cushion"));
      if (s.back) {
        const d = dir(s.back.angle);
        const top = { x: s.x + d.x * s.back.len, y: s.y - 1 + d.y * s.back.len };
        out.push(line({ x: s.x, y: s.y - 1 }, top, 5.4, "outline"), line({ x: s.x, y: s.y - 1 }, top, 3.6, "cushion"));
      }
      return;
    }
    case "pad":
      out.push(circle(j[s.at], s.r ?? 3.2, "sceneFill"), circle(j[s.at], s.r ?? 3.2, "scene", false, 1));
      return;
    case "rails": {
      const d = dir(s.angle ?? 180);
      const len = s.y2 - s.y1;
      out.push(line({ x: s.x, y: s.y2 }, { x: s.x + d.x * len, y: s.y2 + d.y * len }, 1.5, "scene"));
      return;
    }
    case "treadmill":
      out.push(
        poly(
          [
            { x: s.x, y: FLOOR_Y - 4 },
            { x: s.x + s.w, y: FLOOR_Y - 4 },
            { x: s.x + s.w, y: FLOOR_Y },
            { x: s.x, y: FLOOR_Y },
          ],
          "sceneFill",
        ),
        line({ x: s.x + s.w - 2, y: FLOOR_Y - 4 }, { x: s.x + s.w + 6, y: 58 }, 2.5, "scene"),
        line({ x: s.x + s.w + 6, y: 58 }, { x: s.x + s.w - 6, y: 58 }, 2.5, "scene"),
      );
      return;
    case "bike": {
      const crank = { x: s.x + 10, y: s.y + 26 };
      out.push(
        line({ x: s.x - 4, y: s.y }, { x: s.x + 5, y: s.y }, 4, "sceneFill"),
        line({ x: s.x, y: s.y + 2 }, crank, 2.5, "scene"),
        line(crank, { x: s.x + 28, y: s.y - 10 }, 2.5, "scene"),
        line({ x: s.x + 25, y: s.y - 10 }, { x: s.x + 32, y: s.y - 10 }, 3, "scene"),
        circle(crank, 5, "scene", false, 1.5),
        line({ x: s.x - 12, y: FLOOR_Y }, { x: s.x + 36, y: FLOOR_Y }, 3, "sceneFill"),
        line(crank, { x: crank.x, y: FLOOR_Y }, 2, "scene"),
      );
      return;
    }
    case "rower":
      out.push(
        line({ x: s.x, y: FLOOR_Y - 6 }, { x: s.x + s.w, y: FLOOR_Y - 6 }, 2.5, "scene"),
        circle({ x: s.x + s.w, y: FLOOR_Y - 12 }, 7, "sceneFill"),
        line({ x: s.x + s.w - 10, y: FLOOR_Y - 14 }, { x: s.x + s.w - 6, y: FLOOR_Y - 4 }, 2.5, "scene"),
      );
      return;
    case "sled": {
      const h = j[s.at];
      out.push(
        poly(
          [
            { x: h.x + 2, y: h.y },
            { x: h.x + 6, y: h.y },
            { x: h.x + 14, y: FLOOR_Y - 8 },
            { x: h.x + 22, y: FLOOR_Y - 8 },
            { x: h.x + 24, y: FLOOR_Y },
            { x: h.x + 2, y: FLOOR_Y },
          ],
          "sceneFill",
        ),
      );
      return;
    }
    case "mat":
      out.push(line({ x: s.x, y: FLOOR_Y - 0.5 }, { x: s.x + s.w, y: FLOOR_Y - 0.5 }, 2.5, "sceneFill"));
      return;
    case "parallettes":
      out.push(circle({ x: s.x, y: s.y }, 2.4, "scene"), line({ x: s.x, y: s.y + 2 }, { x: s.x, y: FLOOR_Y }, 2, "scene"));
      return;
    case "plateAt":
      out.push(line(offset(j[s.at], 2, -(s.r ?? 9)), offset(j[s.at], 2, s.r ?? 9), 3.5, "sceneFill"));
      return;
    case "handleAt":
      out.push(circle(j[s.at], 2.2, "scene"));
      return;
    case "wheelAt":
      out.push(circle(j[s.at], 4.2, "sceneFill"), circle(j[s.at], 4.2, "scene", false, 1.5));
      return;
    case "rope":
      out.push(line(j[s.at], s.to, s.w ?? 1.5, s.w ? "gear" : "cable"));
      return;
  }
}

/**
 * A square view box around everything the figure reaches during its loop (plus a margin), for small thumbnails where
 * the full scene would leave the figure tiny.
 */
const boundsCache = new Map<string, { x: number; y: number; w: number; h: number }>();
export function demoBounds(spec: Pick<DemoSpec, "family">): { x: number; y: number; w: number; h: number } {
  const f = familyOf(spec);
  const cached = boundsCache.get(f.id);
  if (cached) return cached;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < 12; i++) {
    const { joints } = frame({ family: f.id, equipment: "bodyweight", source: "override" }, i / 12);
    for (const p of Object.values(joints)) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
  }
  const side = Math.max(maxX - minX, maxY - minY) + 16;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const box = { x: round(cx - side / 2), y: round(cy - side / 2), w: round(side), h: round(side) };
  boundsCache.set(f.id, box);
  return box;
}

/**
 * A 4:3 view box for the large demo: everything the figure reaches during its loop, with room for equipment, the floor
 * kept in view, and never outside the full scene. The full scene alone leaves most movements small in a wide frame.
 */
const stageCache = new Map<string, { x: number; y: number; w: number; h: number }>();
export function demoStage(spec: Pick<DemoSpec, "family">): { x: number; y: number; w: number; h: number } {
  const f = familyOf(spec);
  const cached = stageCache.get(f.id);
  if (cached) return cached;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  for (let i = 0; i < 24; i++) {
    const { joints } = frame({ family: f.id, equipment: "bodyweight", source: "override" }, i / 24);
    for (const p of Object.values(joints)) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
    }
  }
  const bottom = Math.min(VIEW_H, FLOOR_Y + 6);
  let h = bottom - (minY - 14);
  let w = Math.max(h * (4 / 3), maxX - minX + 36);
  h = w * (3 / 4);
  if (w > VIEW_W) {
    w = VIEW_W;
    h = VIEW_H;
  }
  const cx = (minX + maxX) / 2;
  const x = Math.min(Math.max(cx - w / 2, 0), VIEW_W - w);
  // A little room above the scene (up to 10 units) so a head near the top bar isn't cut off.
  const y = Math.min(Math.max(bottom - h, -10), VIEW_H - h);
  const box = { x: round(x), y: round(y), w: round(w), h: round(h) };
  stageCache.set(f.id, box);
  return box;
}
