import { describe, expect, it } from "vitest";
import { backBar, demoBounds, demoStage, easeInOut, frame, poseAt, STILL_AT } from "./engine";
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
  it("is a 4:3 box inside the scene (up to 10 units above it, for heads near a top bar) that keeps every joint and the floor in view", async () => {
    const { FAMILIES } = await import("./families");
    const { FLOOR_Y, VIEW_H, VIEW_W } = await import("./skeleton");
    for (const f of Object.values(FAMILIES)) {
      const b = demoStage({ family: f.id });
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(-10);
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

describe("poses that used to look wrong", () => {
  const at = (family: string, t: number, equipment: DemoSpec["equipment"] = "bodyweight") => frame({ family, equipment, source: "override" }, t);

  it.each(["squat_bar", "good_morning"])("%s: the bar sits on the upper back behind the neck, hands at the bar", (family) => {
    for (const t of SAMPLES) {
      const { joints, shapes } = at(family, t, "barbell");
      const hub = backBar(joints);
      // In the torso's own frame (the body leans in a good morning): the bar is on the back side of the spine, and no
      // higher up the spine than the neck (on the shoulders, not over the head).
      const len = Math.hypot(joints.neck.x - joints.hip.x, joints.neck.y - joints.hip.y);
      const up = { x: (joints.neck.x - joints.hip.x) / len, y: (joints.neck.y - joints.hip.y) / len };
      const back = { x: up.y, y: -up.x };
      const rel = { x: hub.x - joints.hip.x, y: hub.y - joints.hip.y };
      expect(rel.x * back.x + rel.y * back.y, `behind the spine, t=${t}`).toBeGreaterThan(3);
      expect(rel.x * up.x + rel.y * up.y, `below the neck, t=${t}`).toBeLessThan(len);
      if (t === 0) expect(hub.x).toBeLessThan(joints.neck.x - 2); // standing tall, facing +x: behind the neck
      // The drawn plate is at that point.
      expect(shapes.some((s) => s.type === "circle" && s.tone === "gearSoft" && Math.abs(s.cx - hub.x) < 0.02 && Math.abs(s.cy - hub.y) < 0.02)).toBe(true);
      // Both hands hold the bar (within the plate), and the elbows point down below the shoulder.
      for (const side of ["N", "F"] as const) {
        expect(Math.hypot(joints[`wrist${side}`].x - hub.x, joints[`wrist${side}`].y - hub.y), `wrist${side} t=${t}`).toBeLessThan(6);
      }
      const down = { x: joints.shoulder.x - joints.neck.x, y: joints.shoulder.y - joints.neck.y };
      const toElbow = { x: joints.elbowN.x - joints.shoulder.x, y: joints.elbowN.y - joints.shoulder.y };
      expect(down.x * toElbow.x + down.y * toElbow.y, `elbow along the torso, t=${t}`).toBeGreaterThan(0);
    }
  });

  it("smith-machine back squat: the guide rail runs through the bar", () => {
    const { joints, shapes } = at("squat_bar", 0.5, "smith_machine");
    const hub = backBar(joints);
    expect(shapes.some((s) => s.type === "line" && s.tone === "scene" && s.x1 === s.x2 && Math.abs(s.x1 - hub.x) < 0.02)).toBe(true);
  });

  it("seated hip abduction: the knees move clearly apart while the feet stay under them", () => {
    const start = at("abduct_seated", 0).joints;
    const open = at("abduct_seated", 0.5).joints;
    expect(open.kneeN.x - open.kneeF.x).toBeGreaterThan(start.kneeN.x - start.kneeF.x + 10);
    for (const j of [start, open]) {
      expect(Math.abs(j.ankleN.x - j.kneeN.x)).toBeLessThan(1);
      expect(Math.abs(j.ankleF.x - j.kneeF.x)).toBeLessThan(1);
    }
  });

  it("decline crunch: head end low, hooked feet fixed, the torso lies above the bench and curls up", () => {
    const low = at("decline_crunch", 0).joints;
    const up = at("decline_crunch", 0.5).joints;
    expect(low.head.y).toBeGreaterThan(low.hip.y);
    expect(low.head.x).toBeLessThan(low.hip.x);
    expect(low.kneeN.y).toBeLessThan(low.hip.y);
    expect(up.head.y).toBeLessThan(up.hip.y - 15);
    for (const t of SAMPLES) {
      const j = at("decline_crunch", t).joints;
      expect(j.ankleN.x).toBeCloseTo(low.ankleN.x, 1);
      expect(j.ankleN.y).toBeCloseTo(low.ankleN.y, 1);
    }
    // The back pad runs under the torso line (below it at the middle of the torso).
    const bench = FAMILIES.decline_crunch.scene!.find((s) => s.kind === "bench" && (s.angle ?? 0) > 180)!;
    if (bench.kind !== "bench") throw new Error("bench");
    const midTorso = { x: (low.hip.x + low.neck.x) / 2, y: (low.hip.y + low.neck.y) / 2 };
    const slope = Math.tan(((bench.angle ?? 0) * Math.PI) / 180);
    const benchY = bench.y - (midTorso.x - bench.x) * slope;
    expect(benchY).toBeGreaterThan(midTorso.y + 3);
  });

  it("pigeon: front knee forward on the floor, back leg long behind, hands down as the chest folds", () => {
    for (const t of [0, 0.5]) {
      const j = at("pigeon", t).joints;
      expect(j.kneeN.x).toBeGreaterThan(j.hip.x + 10);
      expect(j.kneeF.x).toBeLessThan(j.hip.x - 10);
      expect(j.toeF.x).toBeLessThan(j.kneeF.x - 10);
      for (const k of ["kneeN", "kneeF", "ankleF"] as const) expect(j[k].y, `${k} t=${t}`).toBeGreaterThan(FLOOR_Y - 7);
      expect(j.hip.y).toBeGreaterThan(FLOOR_Y - 18);
    }
    const folded = at("pigeon", 0.5).joints;
    expect(folded.wristN.y).toBeGreaterThan(FLOOR_Y - 7);
    expect(folded.head.y).toBeGreaterThan(at("pigeon", 0).joints.head.y);
  });

  it("Pallof press: the cable comes from a column beside the body and the hands press away from it", () => {
    const f = FAMILIES.pallof_press;
    const chest = at("pallof_press", 0, "cable").joints;
    const out = at("pallof_press", 0.5, "cable").joints;
    expect(Math.abs(f.cableFrom!.x - chest.shoulder.x)).toBeLessThan(1);
    expect(out.wristN.x).toBeGreaterThan(f.cableFrom!.x + 20);
    expect(Math.abs(out.wristN.y - f.cableFrom!.y)).toBeLessThan(6);
  });
});

describe("figure (Phase 18)", () => {
  const FIGURE_TONES = new Set(["body", "bodyFar", "bodyLight", "skin", "outline", "muscle", "muscleFar", "muscleSoft"]);
  const spec = (family: string, extra: Partial<DemoSpec> = {}): DemoSpec => ({ family, equipment: "bodyweight", source: "override", ...extra });
  const tones = (s: DemoSpec, t = 0.5) => frame(s, t).shapes.map((x) => x.tone);

  it("tints the worked muscle only when there is one it knows", () => {
    expect(tones(spec("squat", { muscle: "quads" }))).toContain("muscle");
    expect(tones(spec("squat"))).not.toContain("muscle");
    expect(tones(spec("squat", { muscle: "cardio" }))).not.toContain("muscle");
    expect(tones(spec("squat", { muscle: "spleen" }))).not.toContain("muscle");
  });

  it("tints other muscles softly and never repeats the main one", () => {
    expect(tones(spec("squat", { muscle: "quads", otherMuscles: ["glutes"] }))).toContain("muscleSoft");
    expect(tones(spec("squat", { muscle: "quads", otherMuscles: ["quads"] }))).not.toContain("muscleSoft");
  });

  it("tints the far limb darker than the near one in side views", () => {
    const t = tones(spec("squat", { muscle: "quads" }));
    expect(t).toContain("muscleFar");
    expect(t).toContain("muscle");
  });

  it("tints every library muscle somewhere on the figure, in both views", async () => {
    const raw = (await import("@/data/exercises.json")).default as { primaryMuscle: string }[];
    const muscles = [...new Set(raw.map((e) => e.primaryMuscle))].filter((m) => m !== "cardio" && m !== "full_body");
    for (const m of muscles) {
      for (const family of ["stance", "lateral_raise"]) expect(tones(spec(family, { muscle: m })), `${m} ${family}`).toContain("muscle");
    }
  });

  it("draws an outline under each body part: the first figure shape is an outline", () => {
    for (const id of FAMILY_IDS) {
      const first = frame(spec(id), 0).shapes.find((x) => FIGURE_TONES.has(x.tone));
      expect(first?.tone, id).toBe("outline");
    }
  });

  it("lays the floor first and puts a shadow on the floor only when the figure is near it", () => {
    for (const id of FAMILY_IDS) {
      for (const t of [0, 0.5]) {
        const { shapes, joints } = frame(spec(id), t);
        expect(shapes[0].tone, id).toBe("floor");
        const near = Object.values(joints).some((p) => p.y > FLOOR_Y - 26);
        const shadow = shapes.find((x) => x.tone === "shadow");
        expect(Boolean(shadow), `${id} ${t}`).toBe(near);
        if (shadow?.type === "poly") for (const p of shadow.points) expect(Math.abs(p.y - FLOOR_Y)).toBeLessThanOrEqual(2.3);
      }
    }
  });

  it("keeps the whole body (not just its joints) inside the large demo's frame", () => {
    for (const id of FAMILY_IDS) {
      const b = demoStage({ family: id });
      for (const t of [0, 0.25, 0.5, 0.75]) {
        for (const x of frame(spec(id), t).shapes) {
          if (!FIGURE_TONES.has(x.tone)) continue;
          const pts =
            x.type === "poly"
              ? x.points
              : x.type === "circle"
                ? [
                    { x: x.cx - x.r, y: x.cy - x.r },
                    { x: x.cx + x.r, y: x.cy + x.r },
                  ]
                : [];
          for (const p of pts) {
            expect(p.x, id).toBeGreaterThanOrEqual(b.x - 0.5);
            expect(p.x, id).toBeLessThanOrEqual(b.x + b.w + 0.5);
            expect(p.y, id).toBeGreaterThanOrEqual(b.y - 0.5);
            expect(p.y, id).toBeLessThanOrEqual(b.y + b.h + 0.5);
          }
        }
      }
    }
  }, 30_000);
});
