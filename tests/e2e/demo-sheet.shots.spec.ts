/** Contact sheets of every demo movement, drawn straight from the engine (run only with E2E_SHOTS=<dir>). */
import { test } from "@playwright/test";
import raw from "../../src/data/exercises.json";
import { demoStage, frame } from "../../src/lib/exercises/demo/engine";
import { FAMILIES } from "../../src/lib/exercises/demo/families";
import { demoForSlug } from "../../src/lib/exercises/demo/mapping";
import type { DemoSpec, Shape, Tone } from "../../src/lib/exercises/demo/types";

const shots = process.env.E2E_SHOTS;
/** SHEET_ONLY=family,family draws just those, larger. */
const ONLY = process.env.SHEET_ONLY?.split(",");
const SIZE = ONLY ? 420 : 200;
test.skip(!shots, "screenshots only");
test.setTimeout(600_000);

const LIGHT: Record<Tone, string> = {
  body: "#cdc7c0",
  bodyFar: "#a9a39c",
  bodyLight: "#e6e2dd",
  skin: "#cdc7c0",
  outline: "#3b3632",
  muscle: "#f06a25",
  muscleFar: "#c4501f",
  muscleSoft: "#f5c3a0",
  cushion: "#6b645e",
  shadow: "rgba(0,0,0,.13)",
  floor: "#f4f2ef",
  gear: "#b53900",
  gearSoft: "#ffeadc",
  scene: "#9a948d",
  sceneFill: "#e9e6e2",
  ground: "#9a948d",
  cable: "#5f5a55",
};
const FIG = new Set<Tone>(["body", "bodyFar", "bodyLight", "skin", "outline", "muscle", "muscleFar", "muscleSoft", "shadow", "floor"]);

function svg(spec: DemoSpec, t: number): string {
  const b = demoStage(spec);
  const c = LIGHT;
  const el = (s: Shape) => {
    if (s.type === "line")
      return `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="${c[s.tone]}" stroke-width="${s.w}" stroke-linecap="round"/>`;
    if (s.type === "circle")
      return s.fill
        ? `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" fill="${c[s.tone]}"/>`
        : `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" fill="none" stroke="${c[s.tone]}" stroke-width="${s.w ?? 1}"/>`;
    const pts = s.points.map((p) => `${p.x},${p.y}`).join(" ");
    if (FIG.has(s.tone) && s.fill) return `<polygon points="${pts}" fill="${c[s.tone]}"/>`;
    const stroke = c[s.tone === "sceneFill" ? "scene" : s.tone];
    return `<polygon points="${pts}" fill="${s.fill ? c[s.tone] : "none"}" stroke="${stroke}" stroke-width="${s.w ?? 1}" stroke-linejoin="round"/>`;
  };
  return `<svg viewBox="${b.x} ${b.y} ${b.w} ${b.h}" width="${SIZE}" height="${SIZE * 0.75}" style="background:#fff;border:1px solid #ddd">${frame(spec, t).shapes.map(el).join("")}</svg>`;
}

test("demo sheets", async ({ page }) => {
  const specs = new Map<string, { spec: DemoSpec; slug: string }>();
  for (const e of raw as { slug: string }[]) {
    const s = demoForSlug(e.slug);
    if (s && !specs.has(s.family)) specs.set(s.family, { spec: s, slug: e.slug });
  }
  for (const id of Object.keys(FAMILIES))
    if (!specs.has(id)) specs.set(id, { spec: { family: id, equipment: "bodyweight", source: "override" }, slug: `(${id})` });
  const rows = [...specs.values()]
    .filter(({ spec }) => !ONLY || ONLY.includes(spec.family))
    .map(
      ({ spec, slug }) =>
        `<div style="display:flex;gap:4px;align-items:center;margin:2px"><div style="width:150px;font:11px sans-serif">${slug}<br>${spec.family}</div>${[0, 0.25, 0.5, 0.75].map((t) => svg(spec, t)).join("")}</div>`,
    );
  const per = 20;
  for (let i = 0; i < rows.length; i += per) {
    await page.setViewportSize({ width: ONLY ? 1900 : 1000, height: 800 });
    await page.setContent(`<body style="margin:4px;background:#fafafa">${rows.slice(i, i + per).join("")}</body>`);
    await page.screenshot({ path: `${shots}/sheet-${String(i / per).padStart(2, "0")}.png`, fullPage: true });
  }
  console.log(`families: ${specs.size}`);
});
