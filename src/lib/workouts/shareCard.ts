/**
 * "Share a workout as an image": the card's content and layout as pure functions. The client component
 * (src/components/workout/share) only measures text with the canvas and draws the operations returned here.
 *
 * The card is 1080 × 1350 (4:5, fits feeds and stories). Nothing here touches the network; the image is made
 * in the browser and leaves the device only when the user shares or saves it.
 */
import { APP_NAME } from "@/lib/config";
import { formatVolume, type Units } from "@/lib/units";
import { exercisePoints } from "./exerciseStats";
import { formatSet, isPerformed, type SetValues, type TrackingType } from "./tracking";
import { formatElapsed } from "./viewModel";

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;
export const CARD_PADDING = 72;

export type CardTheme = "light" | "dark";
export type ColorRole = "bg" | "card" | "ink" | "muted" | "brand" | "brandInk" | "brandText" | "brandSoft" | "border";

/** Ember colours as hex (from globals.css). The card's theme is chosen per image, independent of the app's. */
export const CARD_PALETTES: Record<CardTheme, Record<ColorRole, string>> = {
  light: {
    bg: "#f8f6f4",
    card: "#ffffff",
    ink: "#1a1512",
    muted: "#5f5a55",
    brand: "#ec6011",
    brandInk: "#190f0a",
    brandText: "#b53900",
    brandSoft: "#ffeadc",
    border: "#e8e4e0",
  },
  dark: {
    bg: "#0e0c0b",
    card: "#191715",
    ink: "#f5f3f1",
    muted: "#aeaaa5",
    brand: "#fd8537",
    brandInk: "#190f0a",
    brandText: "#ffa460",
    brandSoft: "#3f2313",
    border: "#2c2926",
  },
};

export interface FontSpec {
  /** "display" = the app's display face (titles, numbers); "sans" = body text. */
  font: "display" | "sans";
  size: number;
  weight: number;
}
/** Width of `text` in px when drawn in `font` (the component uses CanvasRenderingContext2D.measureText). */
export type Measure = (text: string, font: FontSpec) => number;

export type TextRole = "brand" | "meta" | "title" | "date" | "statLabel" | "statValue" | "section" | "exercise" | "detail" | "best" | "more" | "footer";
export interface TextOp extends FontSpec {
  kind: "text";
  role: TextRole;
  text: string;
  x: number;
  /** Top of the text (drawn with textBaseline "top"). */
  y: number;
  align: "left" | "right" | "center";
  color: ColorRole;
}
export interface RectOp {
  kind: "rect";
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
  color: ColorRole;
}
export type DrawOp = TextOp | RectOp;

// ---------------------------------------------------------------- text fitting

const ELLIPSIS = "…";

/** `text` cut (by code point, so emoji stay whole) to fit `maxWidth`, ending in "…" when cut; "" if nothing fits. */
export function truncateToWidth(text: string, maxWidth: number, font: FontSpec, measure: Measure): string {
  if (measure(text, font) <= maxWidth) return text;
  const chars = Array.from(text);
  let lo = 0;
  let hi = chars.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (measure(chars.slice(0, mid).join("").trimEnd() + ELLIPSIS, font) <= maxWidth) {
      best = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  if (best < 0) return "";
  const head = chars.slice(0, best).join("").trimEnd();
  return head ? head + ELLIPSIS : "";
}

/** Word-wraps `text` into at most `maxLines` lines that fit `maxWidth`; the last line ends in "…" if text is left over. */
export function wrapLines(text: string, maxWidth: number, font: FontSpec, measure: Measure, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let i = 0;
  while (i < words.length && lines.length < maxLines) {
    if (lines.length === maxLines - 1) {
      lines.push(truncateToWidth(words.slice(i).join(" "), maxWidth, font, measure));
      break;
    }
    let line = words[i];
    if (measure(line, font) > maxWidth) {
      // A single word too long for a line: cut it there.
      lines.push(truncateToWidth(line, maxWidth, font, measure));
      i++;
      continue;
    }
    i++;
    while (i < words.length && measure(`${line} ${words[i]}`, font) <= maxWidth) line += ` ${words[i++]}`;
    lines.push(line);
  }
  return lines.filter(Boolean);
}

/** The largest size (2 px steps from `font.size`, not below `min`) at which `text` fits `maxWidth`. */
export function fitFontSize(text: string, maxWidth: number, font: FontSpec, measure: Measure, min: number): number {
  let size = font.size;
  while (size > min && measure(text, { ...font, size }) > maxWidth) size -= 2;
  return Math.max(size, min);
}

/** How many exercise rows fit in `height`; when not all do, room is kept for a "+N more" line. */
export function fitExercises(total: number, height: number, rowHeight: number, moreHeight: number): { shown: number; more: number } {
  if (total * rowHeight <= height) return { shown: total, more: 0 };
  const shown = Math.max(0, Math.min(total, Math.floor((height - moreHeight) / rowHeight)));
  return { shown, more: total - shown };
}

// ---------------------------------------------------------------- content

export interface ShareSet {
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  distanceM: number | null;
  setType: string;
}
export interface ShareCardInput {
  name: string;
  /** YYYY-MM-DD */
  performedOn: string;
  durationSeconds: number | null;
  volumeKg: number;
  setsDone: number;
  /** Personal records set in this workout (as counted on the summary page). */
  records: number;
  /** In workout order. */
  exercises: { name: string; trackingType: TrackingType; sets: ShareSet[] }[];
}
export interface ShareStat {
  label: string;
  value: string;
  highlight: boolean;
}
export interface ShareCardData {
  name: string;
  dateLong: string;
  dateShort: string;
  stats: ShareStat[];
  exercises: { name: string; detail: string; best: string | null }[];
  fileName: string;
}

const toValues = (s: ShareSet): SetValues => ({
  weightKg: s.weightKg ?? 0,
  reps: s.reps ?? 0,
  durationSeconds: s.durationSeconds,
  distanceM: s.distanceM,
});

/** Performed working sets, or the performed warm-ups when that's all there is. */
function countedSets(type: TrackingType, sets: readonly ShareSet[]): ShareSet[] {
  const done = sets.filter((s) => isPerformed(type, toValues(s)));
  const working = done.filter((s) => s.setType !== "warmup");
  return working.length ? working : done;
}

/** The exercise's best set by its tracking type's main measure (same rule as the exercise charts). */
export function bestSetOf(type: TrackingType, sets: readonly ShareSet[]): SetValues | null {
  const counted = countedSets(type, sets);
  if (!counted.length) return null;
  const session = {
    date: "",
    isDeload: false,
    sets: counted.map((s) => ({ ...toValues(s), weightKg: s.weightKg ?? 0, reps: s.reps ?? 0, rpe: null, targetReps: null })),
  };
  return exercisePoints([session], type)[0]?.best ?? null;
}

const dateFmt = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });

/** A safe ASCII file name: "fitplan-push-day-2026-12-22.png". */
export function shareFileName(name: string, performedOn: string): string {
  const slug =
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40)
      .replace(/-+$/, "") || "workout";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(performedOn) ? performedOn : "";
  return `${APP_NAME.toLowerCase()}-${slug}${date ? `-${date}` : ""}.png`;
}

/** Everything the card shows, as text in the user's units. Computed on the server from the summary's numbers. */
export function buildShareCard(input: ShareCardInput, units: Units): ShareCardData {
  const secs = input.durationSeconds;
  const exercises = input.exercises.flatMap((e) => {
    const counted = countedSets(e.trackingType, e.sets);
    if (!counted.length) return [];
    const best = bestSetOf(e.trackingType, e.sets);
    return [{ name: e.name, detail: `${counted.length} ${counted.length === 1 ? "set" : "sets"}`, best: best ? formatSet(e.trackingType, best, units) : null }];
  });
  return {
    name: input.name.trim() || "Workout",
    dateLong: dateFmt(input.performedOn, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).replace(",", ""),
    dateShort: dateFmt(input.performedOn, { day: "numeric", month: "short", year: "numeric" }),
    stats: [
      { label: "Duration", value: secs !== null && secs > 0 && secs < 86400 ? formatElapsed(secs) : "–", highlight: false },
      { label: "Volume", value: input.volumeKg > 0 ? formatVolume(input.volumeKg, units.weight) : "–", highlight: false },
      { label: "Sets", value: String(input.setsDone), highlight: false },
      { label: "Records", value: String(input.records), highlight: input.records > 0 },
    ],
    exercises,
    fileName: shareFileName(input.name, input.performedOn),
  };
}

/** The card as a sentence, for the preview's accessible name. */
export function shareCardAlt(card: ShareCardData): string {
  const stats = card.stats.map((s) => `${s.label} ${s.value}`).join(", ");
  const ex = card.exercises.map((e) => (e.best ? ` ${e.name}, best ${e.best}.` : ` ${e.name}.`)).join("");
  return `Workout card: ${card.name}, ${card.dateLong}. ${stats}.${ex}`;
}

// ---------------------------------------------------------------- layout

const W = CARD_WIDTH;
const H = CARD_HEIGHT;
const P = CARD_PADDING;
const INNER = W - 2 * P;

const F = {
  mark: { font: "display", size: 34, weight: 800 },
  brand: { font: "display", size: 40, weight: 800 },
  meta: { font: "sans", size: 28, weight: 500 },
  title: { font: "display", size: 72, weight: 800 },
  date: { font: "sans", size: 32, weight: 500 },
  statLabel: { font: "sans", size: 28, weight: 500 },
  statValue: { font: "display", size: 64, weight: 700 },
  section: { font: "sans", size: 28, weight: 600 },
  exercise: { font: "sans", size: 34, weight: 600 },
  exerciseCompact: { font: "sans", size: 32, weight: 600 },
  detail: { font: "sans", size: 26, weight: 400 },
  best: { font: "sans", size: 32, weight: 600 },
  more: { font: "sans", size: 28, weight: 500 },
  footer: { font: "sans", size: 26, weight: 500 },
} satisfies Record<string, FontSpec>;
/** Every face and weight the card uses (the component loads these before measuring). */
export const CARD_FONTS: readonly FontSpec[] = Object.values(F);

/** Two-line rows (name + set count) when everything fits; single-line rows when it doesn't. */
const ROW_H = 100;
const ROW_COMPACT = 64;
const MORE_H = 60;
const LIST_PAD = 8;
const CELL_PAD = 32;

/** Positioned rectangles and text for the card, in drawing order (background first). */
export function layoutShareCard(card: ShareCardData, measure: Measure): DrawOp[] {
  const ops: DrawOp[] = [{ kind: "rect", x: 0, y: 0, w: W, h: H, radius: 0, color: "bg" }];
  const text = (role: TextRole, s: string, font: FontSpec, x: number, y: number, color: ColorRole, align: TextOp["align"] = "left") => {
    if (s) ops.push({ kind: "text", role, text: s, x, y, align, color, ...font });
  };

  // Header: our mark + wordmark on the left, short date on the right.
  const MARK = 56;
  ops.push({ kind: "rect", x: P, y: P, w: MARK, h: MARK, radius: 16, color: "brand" });
  text("brand", APP_NAME.charAt(0), F.mark, P + MARK / 2, P + (MARK - F.mark.size) / 2, "brandInk", "center");
  const brandX = P + MARK + 18;
  text("brand", APP_NAME, F.brand, brandX, P + (MARK - F.brand.size) / 2, "ink");
  const brandW = measure(APP_NAME, F.brand);
  text("meta", truncateToWidth(card.dateShort, W - P - (brandX + brandW + 32), F.meta, measure), F.meta, W - P, P + (MARK - F.meta.size) / 2, "muted", "right");

  // Title (up to two lines) and full date.
  let y = P + MARK + 56;
  const LINE = 80;
  for (const line of wrapLines(card.name, INNER, F.title, measure, 2)) {
    text("title", line, F.title, P, y, "ink");
    y += LINE;
  }
  y += 8;
  text("date", truncateToWidth(card.dateLong, INNER, F.date, measure), F.date, P, y, "muted");
  y += F.date.size + 40;

  // Stats: 2 × 2 tiles.
  const GAP = 20;
  const TILE_W = (INNER - GAP) / 2;
  const TILE_H = 148;
  card.stats.slice(0, 4).forEach((s, i) => {
    const tx = P + (i % 2) * (TILE_W + GAP);
    const ty = y + Math.floor(i / 2) * (TILE_H + GAP);
    ops.push({ kind: "rect", x: tx, y: ty, w: TILE_W, h: TILE_H, radius: 28, color: s.highlight ? "brandSoft" : "card" });
    const maxW = TILE_W - 2 * 28;
    text("statLabel", truncateToWidth(s.label, maxW, F.statLabel, measure), F.statLabel, tx + 28, ty + 24, s.highlight ? "brandText" : "muted");
    const size = fitFontSize(s.value, maxW, F.statValue, measure, 36);
    const vf = { ...F.statValue, size };
    text("statValue", truncateToWidth(s.value, maxW, vf, measure), vf, tx + 28, ty + TILE_H - 28 - size, s.highlight ? "brandText" : "ink");
  });
  y += 2 * TILE_H + GAP + 44;

  // Footer first, so the list knows where to stop.
  const footerY = H - P - F.footer.size;
  text("footer", `Tracked with ${APP_NAME}`, F.footer, P, footerY, "muted");

  // Exercises with their best set.
  text("section", "Exercises", F.section, P, y, "muted");
  y += F.section.size + 16;
  const listBottom = footerY - 32;
  const avail = listBottom - y - 2 * LIST_PAD;
  const n = card.exercises.length;
  const compact = n * ROW_H > avail;
  const rowH = compact ? ROW_COMPACT : ROW_H;
  const fit = n === 0 ? { shown: 0, more: 0 } : fitExercises(n, avail, rowH, MORE_H);
  const contentH = n === 0 ? MORE_H : fit.shown * rowH + (fit.more ? MORE_H : 0);
  if (avail < MORE_H) return ops;
  ops.push({ kind: "rect", x: P, y, w: INNER, h: contentH + 2 * LIST_PAD, radius: 28, color: "card" });
  let ry = y + LIST_PAD;
  const left = P + CELL_PAD;
  const right = P + INNER - CELL_PAD;
  if (n === 0) text("more", "No sets logged", F.more, left, ry + (MORE_H - F.more.size) / 2, "muted");
  card.exercises.slice(0, fit.shown).forEach((e, i) => {
    if (i > 0) ops.push({ kind: "rect", x: left, y: ry - 1, w: right - left, h: 2, radius: 0, color: "border" });
    const best = e.best ? truncateToWidth(e.best, (right - left) / 2, F.best, measure) : "";
    const bestW = best ? measure(best, F.best) + 32 : 0;
    const nameFont = compact ? F.exerciseCompact : F.exercise;
    const name = truncateToWidth(e.name, right - left - bestW, nameFont, measure);
    if (compact) text("exercise", name, nameFont, left, ry + (rowH - nameFont.size) / 2, "ink");
    else {
      text("exercise", name, nameFont, left, ry + 14, "ink");
      text("detail", e.detail, F.detail, left, ry + 14 + F.exercise.size + 10, "muted");
    }
    text("best", best, F.best, right, ry + (rowH - F.best.size) / 2, "ink", "right");
    ry += rowH;
  });
  if (fit.more) {
    if (fit.shown > 0) ops.push({ kind: "rect", x: left, y: ry - 1, w: right - left, h: 2, radius: 0, color: "border" });
    text("more", `+${fit.more} more ${fit.more === 1 ? "exercise" : "exercises"}`, F.more, left, ry + (MORE_H - F.more.size) / 2, "muted");
  }
  return ops;
}
