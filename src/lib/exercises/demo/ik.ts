import { anchorPoint, SEG, solve, wrap180 } from "./skeleton";
import type { Anchor, Point, Pose, View } from "./types";

/**
 * Two-joint reach used only when building the motion tables: works out hip/knee or shoulder/elbow angles so a hand or
 * foot lands on a chosen point (a floor spot, a bar, a bench). Keeps planted hands and feet where they belong instead
 * of guessing angles by eye.
 */

export type Limb = "legN" | "legF" | "armN" | "armF";

export interface Placement {
  view: View;
  anchor: Anchor;
  at: Point;
  feet?: "flat" | "relative";
}

const DEG = 180 / Math.PI;
const angleOf = (dx: number, dy: number) => Math.atan2(dx, dy) * DEG;

/** Returns `p` with one limb's two joints set so its end (ankle or wrist) reaches `target` (view-box coordinates). */
export function reach(p: Pose, where: Placement, limb: Limb, target: Point): Pose {
  if (where.view !== "side") throw new Error("reach is side view only");
  const leg = limb.startsWith("leg");
  const side = limb.endsWith("N") ? "N" : "F";
  const j = solve(p, { view: "side", feet: where.feet ?? "flat" });
  const a = anchorPoint(j, where.anchor, "side");
  const offsetX = where.at.x + p.dx - a.x;
  const offsetY = where.at.y - p.rise - a.y;
  const root = leg ? j.hip : j.shoulder;
  const rx = target.x - (root.x + offsetX);
  const ry = target.y - (root.y + offsetY);
  const l1 = leg ? SEG.thigh : SEG.upperArm;
  const l2 = leg ? SEG.shin : SEG.forearm;
  const dist = Math.min(Math.max(Math.hypot(rx, ry), Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.01);
  const toward = angleOf(rx, ry);
  const inner = Math.acos((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)) * DEG;
  // Knees bend forward (thigh ahead of the line to the foot); elbows bend so the forearm turns past the upper arm.
  const first = leg ? toward + inner : toward - inner;
  const mx = Math.sin(first / DEG) * l1;
  const my = Math.cos(first / DEG) * l1;
  const second = angleOf(rx - mx, ry - my);
  const bend = wrap180(leg ? first - second : second - first);
  // Arms can reach a little past straight overhead, so keep shoulder angles in (−90, 270].
  const raw = wrap180(first + p.lean);
  const rootAngle = !leg && raw <= -90 ? raw + 360 : raw;
  return leg ? { ...p, [`hip${side}`]: round1(rootAngle), [`kn${side}`]: round1(bend) } : { ...p, [`sh${side}`]: round1(rootAngle), [`el${side}`]: round1(bend) };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
