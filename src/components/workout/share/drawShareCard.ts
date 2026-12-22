import { CARD_PALETTES, type CardTheme, type DrawOp, type FontSpec } from "@/lib/workouts/shareCard";

/** CSS font families of the page's own (self-hosted) faces, resolved from their CSS variables. */
export interface CardFonts {
  display: string;
  sans: string;
}

const FALLBACK = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Reads the page's display and body font families, so the canvas draws with fonts the app already loaded. */
export function resolveCardFonts(): CardFonts {
  const read = (cssVar: string) => {
    const probe = document.createElement("span");
    probe.style.fontFamily = `var(${cssVar}), ${FALLBACK}`;
    probe.style.position = "absolute";
    probe.style.visibility = "hidden";
    document.body.appendChild(probe);
    const family = getComputedStyle(probe).fontFamily;
    probe.remove();
    return family && !family.startsWith("var(") ? family : FALLBACK;
  };
  return { display: read("--font-display"), sans: read("--font-sans") };
}

export const cssFont = (f: FontSpec, fonts: CardFonts) => `${f.weight} ${f.size}px ${fonts[f.font]}`;

/** Waits until every face/weight used on the card is loaded (so the first image isn't drawn in a fallback). */
export async function loadCardFonts(specs: readonly FontSpec[], fonts: CardFonts): Promise<void> {
  if (typeof document === "undefined" || !document.fonts?.load) return;
  const unique = [...new Set(specs.map((s) => cssFont(s, fonts)))];
  await Promise.all(unique.map((f) => document.fonts.load(f).catch(() => [])));
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
  ctx.fill();
}

/** Draws the operations from layoutShareCard. No decisions here: positions and text are already fitted. */
export function drawShareCard(ctx: CanvasRenderingContext2D, ops: readonly DrawOp[], theme: CardTheme, fonts: CardFonts): void {
  const palette = CARD_PALETTES[theme];
  ctx.textBaseline = "top";
  for (const op of ops) {
    ctx.fillStyle = palette[op.color];
    if (op.kind === "rect") {
      if (op.radius > 0) roundedRect(ctx, op.x, op.y, op.w, op.h, op.radius);
      else ctx.fillRect(op.x, op.y, op.w, op.h);
      continue;
    }
    ctx.font = cssFont(op, fonts);
    ctx.textAlign = op.align;
    ctx.fillText(op.text, op.x, op.y);
  }
}
