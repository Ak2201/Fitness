import { describe, expect, it } from "vitest";
import {
  bestSetOf,
  buildShareCard,
  CARD_HEIGHT,
  CARD_PADDING,
  CARD_PALETTES,
  CARD_WIDTH,
  fitExercises,
  fitFontSize,
  layoutShareCard,
  shareCardAlt,
  shareFileName,
  truncateToWidth,
  wrapLines,
  type FontSpec,
  type ShareCardInput,
  type TextOp,
} from "./shareCard";

/** Fake measurer: every character is half the font size wide (bold a little wider). */
const measure = (text: string, f: FontSpec) => Array.from(text).length * f.size * (f.weight >= 700 ? 0.6 : 0.5);
const font: FontSpec = { font: "sans", size: 20, weight: 400 }; // 10 px a character

const set = (weightKg: number | null, reps: number | null, setType = "normal", extra: { durationSeconds?: number; distanceM?: number } = {}) => ({
  weightKg,
  reps,
  durationSeconds: extra.durationSeconds ?? null,
  distanceM: extra.distanceM ?? null,
  setType,
});

const input = (over: Partial<ShareCardInput> = {}): ShareCardInput => ({
  name: "Push day",
  performedOn: "2026-12-22",
  durationSeconds: 3723,
  volumeKg: 12345.4,
  setsDone: 18,
  records: 2,
  exercises: [
    { name: "Bench press", trackingType: "weight_reps", sets: [set(60, 10, "warmup"), set(100, 5), set(105, 3), set(90, 8)] },
    { name: "Plank", trackingType: "duration", sets: [set(null, null, "normal", { durationSeconds: 60 }), set(null, null, "normal", { durationSeconds: 75 })] },
  ],
  ...over,
});

describe("truncateToWidth", () => {
  it("keeps text that fits", () => {
    expect(truncateToWidth("Bench", 50, font, measure)).toBe("Bench");
  });
  it("cuts with an ellipsis so the result fits", () => {
    const out = truncateToWidth("Incline dumbbell press", 100, font, measure);
    expect(out.endsWith("…")).toBe(true);
    expect(measure(out, font)).toBeLessThanOrEqual(100);
    expect(out).toBe("Incline d…");
  });
  it("never splits an emoji or other astral character in half", () => {
    const out = truncateToWidth("💪💪💪💪💪💪", 40, font, measure);
    expect(out).toBe("💪💪💪…");
  });
  it("returns an empty string when not even the ellipsis fits", () => {
    expect(truncateToWidth("Squat", 5, font, measure)).toBe("");
  });
  it("trims trailing spaces before the ellipsis", () => {
    expect(truncateToWidth("Leg day plus", 90, font, measure)).toBe("Leg day…");
  });
});

describe("wrapLines", () => {
  it("wraps at word boundaries", () => {
    expect(wrapLines("Upper body strength", 120, font, measure, 3)).toEqual(["Upper body", "strength"]);
  });
  it("limits to maxLines and ellipsises the last one", () => {
    const lines = wrapLines("One two three four five six seven", 100, font, measure, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith("…")).toBe(true);
    for (const l of lines) expect(measure(l, font)).toBeLessThanOrEqual(100);
  });
  it("breaks a single over-long word by truncating it", () => {
    const lines = wrapLines("Supercalifragilistic", 100, font, measure, 2);
    expect(lines).toHaveLength(1);
    expect(lines[0].endsWith("…")).toBe(true);
  });
  it("returns no lines for blank text", () => {
    expect(wrapLines("   ", 100, font, measure, 2)).toEqual([]);
  });
});

describe("fitFontSize", () => {
  it("keeps the start size when the text fits", () => {
    expect(fitFontSize("1:02", 400, { font: "display", size: 60, weight: 700 }, measure, 36)).toBe(60);
  });
  it("shrinks until it fits, but never below the minimum", () => {
    const size = fitFontSize("123,456,789 lb", 300, { font: "display", size: 60, weight: 700 }, measure, 20);
    expect(size).toBeLessThan(60);
    expect(measure("123,456,789 lb", { font: "display", size, weight: 700 })).toBeLessThanOrEqual(300);
    expect(fitFontSize("x".repeat(200), 100, { font: "display", size: 60, weight: 700 }, measure, 36)).toBe(36);
  });
});

describe("fitExercises", () => {
  it("shows everything when it all fits", () => {
    expect(fitExercises(3, 300, 100, 50)).toEqual({ shown: 3, more: 0 });
  });
  it("leaves room for a '+N more' line when not everything fits", () => {
    // 4 rows of 100 need 400; only 350 available → 2 rows + more line (250) fits, 3 rows + more (350) fits too.
    expect(fitExercises(4, 350, 100, 50)).toEqual({ shown: 3, more: 1 });
    expect(fitExercises(10, 260, 100, 50)).toEqual({ shown: 2, more: 8 });
  });
  it("copes with no room or no exercises", () => {
    expect(fitExercises(0, 300, 100, 50)).toEqual({ shown: 0, more: 0 });
    expect(fitExercises(5, 40, 100, 50)).toEqual({ shown: 0, more: 5 });
  });
});

describe("bestSetOf", () => {
  it("picks the best working set by estimated 1RM and ignores warm-ups", () => {
    expect(bestSetOf("weight_reps", [set(200, 1, "warmup"), set(100, 5), set(105, 3), set(90, 8)])).toMatchObject({ weightKg: 100, reps: 5 });
  });
  it("falls back to warm-ups when nothing else was done, and to null when nothing was performed", () => {
    expect(bestSetOf("weight_reps", [set(40, 10, "warmup")])).toMatchObject({ weightKg: 40, reps: 10 });
    expect(bestSetOf("weight_reps", [set(40, 0)])).toBeNull();
    expect(bestSetOf("weight_reps", [])).toBeNull();
  });
  it("uses each tracking type's main measure (assisted: less help is better)", () => {
    expect(bestSetOf("assisted_bodyweight", [set(30, 8), set(20, 8), set(25, 10)])).toMatchObject({ weightKg: 20 });
    expect(bestSetOf("duration", [set(null, null, "normal", { durationSeconds: 60 }), set(null, null, "normal", { durationSeconds: 90 })])).toMatchObject({
      durationSeconds: 90,
    });
  });
});

describe("buildShareCard", () => {
  it("formats stats and best sets in the user's units", () => {
    const card = buildShareCard(input(), { weight: "lb", distance: "mi" });
    expect(card.name).toBe("Push day");
    expect(card.dateLong).toBe("Tuesday 22 December 2026");
    expect(card.dateShort).toBe("22 Dec 2026");
    expect(card.stats).toEqual([
      { label: "Duration", value: "1:02:03", highlight: false },
      { label: "Volume", value: "27,217 lb", highlight: false },
      { label: "Sets", value: "18", highlight: false },
      { label: "Records", value: "2", highlight: true },
    ]);
    expect(card.exercises).toEqual([
      { name: "Bench press", detail: "3 sets", best: "220.5 lb × 5" },
      { name: "Plank", detail: "2 sets", best: "1:15" },
    ]);
    expect(card.fileName).toBe("fitplan-push-day-2026-12-22.png");
  });
  it("shows a dash for missing duration and volume, and no highlight without records", () => {
    const card = buildShareCard(input({ durationSeconds: null, volumeKg: 0, records: 0 }), { weight: "kg", distance: "km" });
    expect(card.stats[0].value).toBe("–");
    expect(card.stats[1].value).toBe("–");
    expect(card.stats[3]).toEqual({ label: "Records", value: "0", highlight: false });
    expect(buildShareCard(input({ durationSeconds: 90000 }), { weight: "kg", distance: "km" }).stats[0].value).toBe("–");
  });
  it("counts one set in the singular and drops exercises with nothing logged", () => {
    const card = buildShareCard(
      input({ exercises: [{ name: "Row", trackingType: "weight_reps", sets: [set(50, 10)] }, { name: "Empty", trackingType: "weight_reps", sets: [] }] }),
      { weight: "kg", distance: "km" },
    );
    expect(card.exercises).toEqual([{ name: "Row", detail: "1 set", best: "50 kg × 10" }]);
  });
  it("uses a fallback name when the workout has none", () => {
    expect(buildShareCard(input({ name: "  " }), { weight: "kg", distance: "km" }).name).toBe("Workout");
  });
});

describe("shareFileName", () => {
  it("makes a safe ASCII slug", () => {
    expect(shareFileName("Leg Day: Heavy!! 💪", "2026-01-02")).toBe("fitplan-leg-day-heavy-2026-01-02.png");
    expect(shareFileName("💪", "2026-01-02")).toBe("fitplan-workout-2026-01-02.png");
    expect(shareFileName("a".repeat(100), "2026-01-02")).toBe(`fitplan-${"a".repeat(40)}-2026-01-02.png`);
  });
});

describe("layoutShareCard", () => {
  const many = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ name: `Exercise number ${i + 1} with a very long name indeed`, trackingType: "weight_reps" as const, sets: [set(80, 8)] }));
  const card = (n = 2, name = "Push day") => buildShareCard(input({ name, exercises: many(n) }), { weight: "kg", distance: "km" });
  const texts = (ops: ReturnType<typeof layoutShareCard>) => ops.filter((o): o is TextOp => o.kind === "text");

  it("keeps every element inside the card and its margins", () => {
    for (const n of [0, 1, 4, 30]) {
      const ops = layoutShareCard(card(n), measure);
      for (const op of ops) {
        if (op.kind === "rect") {
          expect(op.x).toBeGreaterThanOrEqual(0);
          expect(op.y).toBeGreaterThanOrEqual(0);
          expect(op.x + op.w).toBeLessThanOrEqual(CARD_WIDTH);
          expect(op.y + op.h).toBeLessThanOrEqual(CARD_HEIGHT);
          continue;
        }
        const w = measure(op.text, op);
        const left = op.align === "right" ? op.x - w : op.align === "center" ? op.x - w / 2 : op.x;
        expect(left).toBeGreaterThanOrEqual(CARD_PADDING - 0.001);
        expect(left + w).toBeLessThanOrEqual(CARD_WIDTH - CARD_PADDING + 0.001);
        expect(op.y).toBeGreaterThanOrEqual(CARD_PADDING - 0.001);
        expect(op.y + op.size).toBeLessThanOrEqual(CARD_HEIGHT - CARD_PADDING + 0.001);
      }
    }
  });

  it("starts with the background and draws the wordmark, name and stats", () => {
    const ops = layoutShareCard(card(), measure);
    expect(ops[0]).toMatchObject({ kind: "rect", x: 0, y: 0, w: CARD_WIDTH, h: CARD_HEIGHT, color: "bg" });
    const t = texts(ops).map((o) => o.text);
    expect(t).toContain("FitPlan");
    expect(t).toContain("Push day");
    expect(t).toContain("Tuesday 22 December 2026");
    expect(t).toEqual(expect.arrayContaining(["Duration", "Volume", "Sets", "Records", "1:02:03", "12,345 kg", "18", "2"]));
  });

  it("wraps a long workout name onto at most two lines", () => {
    const ops = layoutShareCard(card(2, "A very long workout name that goes on and on and on and on forever"), measure);
    const title = texts(ops).filter((o) => o.role === "title");
    expect(title.length).toBe(2);
    expect(title[1].text.endsWith("…")).toBe(true);
  });

  it("shows '+N more' when the exercises don't fit, without overlapping the footer", () => {
    const ops = layoutShareCard(card(30), measure);
    const more = texts(ops).find((o) => /^\+\d+ more exercises?$/.test(o.text));
    expect(more).toBeDefined();
    const rows = texts(ops).filter((o) => o.role === "exercise");
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length + Number(more!.text.match(/\d+/)![0])).toBe(30);
    const footer = texts(ops).find((o) => o.role === "footer")!;
    for (const o of texts(ops)) if (o.role !== "footer") expect(o.y + o.size).toBeLessThanOrEqual(footer.y);
  });

  it("truncates the exercise name but keeps the best set whole", () => {
    const ops = layoutShareCard(card(1), measure);
    const name = texts(ops).find((o) => o.role === "exercise")!;
    const best = texts(ops).find((o) => o.role === "best")!;
    expect(name.text.endsWith("…")).toBe(true);
    expect(best.text).toBe("80 kg × 8");
    expect(name.x + measure(name.text, name)).toBeLessThan(best.x - measure(best.text, best));
  });

  it("switches to single-line rows so a typical workout (6 exercises) fits without '+N more'", () => {
    for (const n of [5, 6, 7]) {
      const ops = layoutShareCard(card(n), measure);
      expect(texts(ops).filter((o) => o.role === "exercise")).toHaveLength(n);
      expect(texts(ops).some((o) => o.role === "more")).toBe(false);
      expect(texts(ops).some((o) => o.role === "detail")).toBe(false);
      const footer = texts(ops).find((o) => o.role === "footer")!;
      const ys = texts(ops)
        .filter((o) => o.role === "exercise")
        .map((o) => o.y);
      for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(56);
      for (const o of texts(ops)) if (o.role !== "footer") expect(o.y + o.size).toBeLessThanOrEqual(footer.y);
    }
  });

  it("keeps each stat label above its value inside the tile", () => {
    const ops = layoutShareCard(card(), measure);
    const labels = texts(ops).filter((o) => o.role === "statLabel");
    const values = texts(ops).filter((o) => o.role === "statValue");
    const tiles = ops.filter((o) => o.kind === "rect" && (o.color === "card" || o.color === "brandSoft")).slice(0, 4);
    labels.forEach((l, i) => {
      expect(l.y + l.size).toBeLessThanOrEqual(values[i].y);
      const t = tiles[i] as { y: number; h: number };
      expect(values[i].y + values[i].size).toBeLessThanOrEqual(t.y + t.h);
    });
  });

  it("does not let rows overlap", () => {
    const ops = layoutShareCard(card(4), measure);
    const ys = texts(ops)
      .filter((o) => o.role === "exercise")
      .map((o) => o.y);
    for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(64);
  });

  it("puts a friendly line in place of the list when nothing was logged", () => {
    const ops = layoutShareCard(card(0), measure);
    expect(texts(ops).some((o) => o.text === "No sets logged")).toBe(true);
  });
});

describe("palettes", () => {
  it("never puts light text on the orange mark", () => {
    for (const p of Object.values(CARD_PALETTES)) expect(p.brandInk.toLowerCase()).not.toBe("#ffffff");
  });
});

describe("shareCardAlt", () => {
  it("reads out what the image shows", () => {
    const alt = shareCardAlt(buildShareCard(input(), { weight: "kg", distance: "km" }));
    expect(alt).toBe(
      "Workout card: Push day, Tuesday 22 December 2026. Duration 1:02:03, Volume 12,345 kg, Sets 18, Records 2. Bench press, best 100 kg × 5. Plank, best 1:15.",
    );
  });
});
