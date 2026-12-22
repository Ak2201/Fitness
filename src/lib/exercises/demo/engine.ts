import { FAMILIES } from "./families";
import { dir, FLOOR_Y, place, round, solve, VIEW_H, VIEW_W } from "./skeleton";
import type { DemoSpec, Equipment, Family, Joints, Point, Pose, SceneItem, Shape, Tone } from "./types";

/** Smooth start and stop between two key poses (sine in-out): 0 → 0, 1 → 1. */
export function easeInOut(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  return round(-(Math.cos(Math.PI * u) - 1) / 2 * 1e6) / 1e6;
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
  const joints = place(solve(p, { view: f.view, feet: f.feet ?? "flat", torsoScale: f.torsoScale, thighScale: f.thighScale, elbowBend: f.elbowBend }), f.anchor, f.view, { x: f.at.x + p.dx, y: f.at.y - p.rise });
  const shapes: Shape[] = [];
  const machine = spec.equipment === "machine" || spec.equipment === "smith_machine";
  for (const s of f.scene ?? []) drawScene(shapes, s, joints);
  if (machine) for (const s of f.machine ?? []) drawScene(shapes, s, joints);
  shapes.push(line({ x: 4, y: FLOOR_Y }, { x: 156, y: FLOOR_Y }, 1.5, "ground"));
  drawFigure(shapes, joints, f);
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

function drawFigure(out: Shape[], j: Joints, f: Family) {
  if (f.view === "front") {
    const limbs = (tone: Tone, side: "N" | "F") => {
      out.push(line(j[`hip${side}`], j[`knee${side}`], 5.5, tone), line(j[`knee${side}`], j[`ankle${side}`], 4.5, tone), line(j[`ankle${side}`], j[`toe${side}`], 3.5, tone));
    };
    const arms = (tone: Tone, side: "N" | "F") => {
      out.push(line(j[`shoulder${side}`], j[`elbow${side}`], 4.5, tone), line(j[`elbow${side}`], j[`wrist${side}`], 4, tone), line(j[`wrist${side}`], j[`hand${side}`], 3.5, tone));
    };
    limbs("body", "F");
    limbs("body", "N");
    out.push(line(j.hipF, j.hipN, 6, "body"), line(j.hip, j.shoulder, 8, "body"), line(j.shoulderF, j.shoulderN, 6, "body"), line(j.shoulder, j.neck, 3, "body"));
    out.push(circle(j.head, 5, "skin"));
    arms("body", "F");
    arms("body", "N");
    return;
  }
  // Far limbs first (lighter), then torso and head, then the near limbs on top.
  out.push(line(j.hip, j.kneeF, 5.5, "bodyFar"), line(j.kneeF, j.ankleF, 4.5, "bodyFar"), line(j.ankleF, j.toeF, 3.5, "bodyFar"));
  out.push(line(j.shoulder, j.elbowF, 4.5, "bodyFar"), line(j.elbowF, j.wristF, 4, "bodyFar"), line(j.wristF, j.handF, 3.5, "bodyFar"));
  out.push(line(j.hip, j.neck, 7.5, "body"), circle(j.head, 5, "skin"));
  out.push(line(j.hip, j.kneeN, 5.5, "body"), line(j.kneeN, j.ankleN, 4.5, "body"), line(j.ankleN, j.toeN, 3.5, "body"));
  out.push(line(j.shoulder, j.elbowN, 4.5, "body"), line(j.elbowN, j.wristN, 4, "body"), line(j.wristN, j.handN, 3.5, "body"));
}

const grip = (j: Joints, side: "N" | "F"): Point => mid(j[`wrist${side}`], j[`hand${side}`]);

function plate(out: Shape[], c: Point, r = 8) {
  out.push(circle(c, r, "gearSoft"), circle(c, r, "gear", false, 1.5), circle(c, 1.6, "gear"));
}
function dumbbell(out: Shape[], c: Point, soft = false) {
  out.push(circle(c, 3.2, soft ? "gearSoft" : "gear"));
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
      out.push(line({ x: s.x, y: s.y }, end, 4.5, "sceneFill"));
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
      out.push(line({ x: s.x, y: s.y }, { x: s.x + s.w, y: s.y }, 4.5, "sceneFill"));
      out.push(line({ x: s.x + s.w / 2, y: s.y + 2 }, { x: s.x + s.w / 2, y: FLOOR_Y }, 2, "scene"));
      if (s.back) {
        const d = dir(s.back.angle);
        out.push(line({ x: s.x, y: s.y - 1 }, { x: s.x + d.x * s.back.len, y: s.y - 1 + d.y * s.back.len }, 4.5, "sceneFill"));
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
  const y = Math.min(Math.max(bottom - h, 0), VIEW_H - h);
  const box = { x: round(x), y: round(y), w: round(w), h: round(h) };
  stageCache.set(f.id, box);
  return box;
}
