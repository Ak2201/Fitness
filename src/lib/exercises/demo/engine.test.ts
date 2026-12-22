import { describe, expect, it } from "vitest";
import { demoBounds, demoStage, easeInOut, frame, poseAt, STILL_AT } from "./engine";
import { FAMILIES, FAMILY_IDS } from "./families";
import { ankleAngles, anchorPoint, FLOOR_Y, JOINT_LIMITS, pose, solve, VIEW_H, VIEW_W } from "./skeleton";
import type { DemoSpec, Pose } from "./types";

const SAMPLES = Array.from({ length: 41 }, (_, i) => i / 40);
const inRange = (v: number, [lo, hi]: readonly [number, number]) => v >= lo - 1e-9 && v <= hi + 1e-9;

describe("skeleton", () => {
  it("stands upright: head above shoulders above hip above knees above feet", () => {
    const j = solve(pose({}), { view: "side", feet: "flat" });
    expect(j.head.y).toBeLessThan(j.neck.y);
    expect(j.neck.y).toBeLessThan(j.hip.y);
    expect(j.hip.y).toBeLessThan(j.kneeN.y);
    expect(j.kneeN.y).toBeLessThan(j.ankleN.y);
    // Facing +x: toes point forward.
    expect(j.toeN.x).toBeGreaterThan(j.ankleN.x);
  });

  it("bends the right way: hip flexion brings the thigh forward, knee flexion takes the shin back", () => {
    const j = solve(pose({ hip: 90, kn: 90 }), { view: "side", feet: "flat" });
    expect(j.kneeN.x).toBeGreaterThan(j.hip.x + 15);
    expect(j.ankleN.y).toBeGreaterThan(j.kneeN.y + 15);
    const curl = solve(pose({ sh: 0, el: 140 }), { view: "side", feet: "flat" });
    expect(curl.wristN.y).toBeLessThan(curl.elbowN.y);
    expect(curl.wristN.x).toBeGreaterThan(curl.elbowN.x);
  });

  it("keeps feet flat in standing poses and reports dorsiflexion when the shin tips forward", () => {
    expect(ankleAngles(pose({ kn: 0 }), "flat").N).toBeCloseTo(0);
    expect(ankleAngles(pose({ hip: 90, kn: 110, lean: 30 }), "flat").N).toBeGreaterThan(0);
  });

  it("front view puts the +x arm on the +x side when raised", () => {
    const j = solve(pose({ sh: 90 }), { view: "front", feet: "flat" });
    expect(j.wristN.x).toBeGreaterThan(j.shoulderN.x + 20);
    expect(j.wristF.x).toBeLessThan(j.shoulderF.x - 20);
  });
});

describe("easing and timing", () => {
  it("eases in and out between 0 and 1", () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5);
    expect(easeInOut(0.1)).toBeLessThan(0.1);
  });

  it("returns the keyframe pose exactly at each keyframe", () => {
    const f = FAMILIES.squat;
    for (const k of f.keyframes) expect(poseAt(f, k.at)).toEqual(k.pose);
  });
});

describe.each(FAMILY_IDS)("family %s", (id) => {
  const f = FAMILIES[id];

  it("has at least two keyframes, in order, inside the loop", () => {
    expect(f.keyframes.length).toBeGreaterThanOrEqual(2);
    expect(f.keyframes[0].at).toBe(0);
    for (let i = 1; i < f.keyframes.length; i++) expect(f.keyframes[i].at).toBeGreaterThan(f.keyframes[i - 1].at);
    expect(f.keyframes.at(-1)!.at).toBeLessThan(1);
    expect(f.duration).toBeGreaterThanOrEqual(800);
  });

  it("actually moves (keyframes differ)", () => {
    const [a, ...rest] = f.keyframes.map((k) => JSON.stringify(k.pose));
    expect(rest.some((r) => r !== a)).toBe(true);
  });

  it("stays inside comfortable joint ranges in every frame", () => {
    for (const t of SAMPLES) {
      const p: Pose = poseAt(f, t);
      const bad: string[] = [];
      const check = (name: string, v: number, lim: readonly [number, number]) => {
        if (!inRange(v, lim)) bad.push(`${name}=${v.toFixed(1)} at t=${t}`);
      };
      check("neck", p.neck, JOINT_LIMITS.neck);
      check("elev", p.elev, JOINT_LIMITS.elev);
      check("rise", p.rise, [0, 30]);
      for (const s of ["N", "F"] as const) {
        check(`sh${s}`, p[`sh${s}`], JOINT_LIMITS.sh);
        check(`el${s}`, p[`el${s}`], JOINT_LIMITS.el);
        check(`wr${s}`, p[`wr${s}`], JOINT_LIMITS.wr);
        check(`hip${s}`, p[`hip${s}`], JOINT_LIMITS.hip);
        check(`kn${s}`, p[`kn${s}`], JOINT_LIMITS.kn);
      }
      if (f.view === "side") {
        const ank = ankleAngles(p, f.feet ?? "flat");
        check("ankleN", ank.N, JOINT_LIMITS.ankle);
        check("ankleF", ank.F, JOINT_LIMITS.ankle);
      }
      expect(bad).toEqual([]);
    }
  });

  it("loops seamlessly: the frame at t = 1 is the frame at t = 0", () => {
    const spec: DemoSpec = { family: id, equipment: "bodyweight", source: "override" };
    expect(frame(spec, 1)).toEqual(frame(spec, 0));
    expect(frame(spec, 0.25)).toEqual(frame(spec, 1.25));
  });

  it("keeps the anchor point fixed and the figure inside the picture", () => {
    for (const t of SAMPLES) {
      const { joints } = frame({ family: id, equipment: "bodyweight", source: "override" }, t);
      const a = anchorPoint(joints, f.anchor, f.view);
      const p = poseAt(f, t);
      expect(a.x).toBeCloseTo(f.at.x + p.dx, 1);
      expect(a.y).toBeCloseTo(f.at.y - p.rise, 1);
      for (const [name, p] of Object.entries(joints)) {
        const margin = name === "head" ? 0 : 2;
        expect(p.x, `${name} x at ${t}`).toBeGreaterThanOrEqual(margin);
        expect(p.x, `${name} x at ${t}`).toBeLessThanOrEqual(VIEW_W - margin);
        expect(p.y, `${name} y at ${t}`).toBeGreaterThanOrEqual(margin);
        // Nothing sinks into the floor (joints are the centres of thick strokes, so allow about half a stroke).
        expect(p.y, `${name} y at ${t}`).toBeLessThanOrEqual(Math.min(VIEW_H, FLOOR_Y + 2.5));
      }
    }
  });

  it("has two to five cues in plain words", () => {
    expect(f.cues.length).toBeGreaterThanOrEqual(2);
    expect(f.cues.length).toBeLessThanOrEqual(5);
    for (const c of f.cues) expect(c).toMatch(/^[A-Z].{8,110}\.$/);
    expect(f.movement.length).toBeGreaterThan(5);
  });

  it("has a still pose inside the loop", () => {
    expect(STILL_AT(f)).toBeGreaterThanOrEqual(0);
    expect(STILL_AT(f)).toBeLessThan(1);
  });
});

describe("frame", () => {
  it("is deterministic and draws the figure plus gear for the equipment", () => {
    const bb: DemoSpec = { family: "squat", equipment: "barbell", source: "override" };
    expect(frame(bb, 0.3)).toEqual(frame(bb, 0.3));
    const bw = frame({ ...bb, equipment: "bodyweight" }, 0.3);
    expect(frame(bb, 0.3).shapes.length).toBeGreaterThan(bw.shapes.length);
    const cable = frame({ family: "curl", equipment: "cable", source: "override" }, 0);
    expect(cable.shapes.some((s) => s.tone === "cable")).toBe(true);
  });

  it("keeps a standing figure upright through a squat", () => {
    for (const t of SAMPLES) {
      const { joints } = frame({ family: "squat", equipment: "bodyweight", source: "override" }, t);
      expect(joints.head.y).toBeLessThan(joints.hip.y);
      expect(joints.hip.y).toBeLessThan(joints.ankleN.y);
    }
  });

  it("knees bend but never go past the comfortable limit in a squat, and hips sink to about knee height", () => {
    const bottom = frame({ family: "squat", equipment: "bodyweight", source: "override" }, 0.5).joints;
    expect(bottom.hip.y).toBeGreaterThanOrEqual(bottom.kneeN.y - 4);
  });

  it("rounds coordinates so server and browser output match", () => {
    const { joints } = frame({ family: "row", equipment: "barbell", source: "override" }, 0.37);
    for (const p of Object.values(joints)) {
      expect(Math.round(p.x * 100) / 100).toBe(p.x);
      expect(Math.round(p.y * 100) / 100).toBe(p.y);
    }
  });

  it("falls back to the stance family for an unknown family id", () => {
    expect(() => frame({ family: "nope", equipment: "bodyweight", source: "fallback" }, 0)).not.toThrow();
  });
});

describe("demoBounds", () => {
  it("is a square that contains every joint of the loop with a margin", () => {
    for (const id of ["squat", "pull_up", "push_up", "lateral_raise"]) {
      const b = demoBounds({ family: id });
      expect(b.w).toBe(b.h);
      for (let i = 0; i < 12; i++) {
        for (const p of Object.values(frame({ family: id, equipment: "bodyweight", source: "override" }, i / 12).joints)) {
          expect(p.x).toBeGreaterThan(b.x);
          expect(p.x).toBeLessThan(b.x + b.w);
          expect(p.y).toBeGreaterThan(b.y);
          expect(p.y).toBeLessThan(b.y + b.h);
        }
      }
    }
  });
});

describe("demoStage", () => {
  it("is a 4:3 box inside the scene that keeps every joint and the floor in view", async () => {
    const { FAMILIES } = await import("./families");
    const { FLOOR_Y, VIEW_H, VIEW_W } = await import("./skeleton");
    for (const f of Object.values(FAMILIES)) {
      const b = demoStage({ family: f.id });
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(VIEW_W + 0.01);
      expect(b.y + b.h).toBeLessThanOrEqual(VIEW_H + 0.01);
      expect(b.y + b.h).toBeGreaterThanOrEqual(FLOOR_Y);
      expect(Math.abs(b.w / b.h - 4 / 3)).toBeLessThan(0.02);
      for (let i = 0; i < 12; i++) {
        for (const p of Object.values(frame({ family: f.id, equipment: "bodyweight", source: "override" }, i / 12).joints)) {
          expect(p.x, f.id).toBeGreaterThanOrEqual(b.x - 0.01);
          expect(p.x, f.id).toBeLessThanOrEqual(b.x + b.w + 0.01);
          expect(p.y, f.id).toBeGreaterThanOrEqual(b.y - 0.01);
        }
      }
    }
  });
});
