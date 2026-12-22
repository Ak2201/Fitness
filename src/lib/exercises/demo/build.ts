import { reach, type Limb, type Placement } from "./ik";
import { place, pose, solve, type PoseInput } from "./skeleton";
import type { Family, JointName, Keyframe, Point, Pose } from "./types";

/** Helpers for writing the motion tables. Only used while the tables are built (once, at module load). */

export { pose as P };
export type { PoseInput };

/** Keyframes at explicit loop positions. */
export function keys(...list: [number, Pose][]): Keyframe[] {
  return list.map(([at, p]) => ({ at, pose: p }));
}

/** Keyframes spread evenly over the loop. */
export function even(...poses: Pose[]): Keyframe[] {
  return poses.map((p, i) => ({ at: Math.round((i / poses.length) * 1000) / 1000, pose: p }));
}

/** World position of a joint for a pose placed like `where`. */
export function jointAt(
  p: Pose,
  where: Placement,
  joint: JointName,
  opts: { torsoScale?: number; thighScale?: number; elbowBend?: "forward" | "back" } = {},
): Point {
  const j = place(solve(p, { view: where.view, feet: where.feet ?? "flat", torsoScale: opts.torsoScale, thighScale: opts.thighScale, elbowBend: opts.elbowBend }), where.anchor, where.view, {
    x: where.at.x + p.dx,
    y: where.at.y - p.rise,
  });
  return j[joint];
}

/** Sets one or more limbs so their ends land on target points. */
export function reachAll(p: Pose, where: Placement, targets: Partial<Record<Limb, Point>>): Pose {
  let out = p;
  for (const limb of ["legN", "legF", "armN", "armF"] as const) {
    const t = targets[limb];
    if (t) out = reach(out, where, limb, t);
  }
  return out;
}

/** Both hands to the same point (a bar or handle held with both hands). */
export function handsTo(p: Pose, where: Placement, target: Point): Pose {
  return reachAll(p, where, { armN: target, armF: target });
}

/** The placement fields of a family, for reach(). */
export function where(f: Pick<Family, "view" | "anchor" | "at" | "feet">): Placement {
  return { view: f.view, anchor: f.anchor, at: f.at, feet: f.feet };
}

export const off = (p: Point, dx: number, dy: number): Point => ({ x: p.x + dx, y: p.y + dy });
