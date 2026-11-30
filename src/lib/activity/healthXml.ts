/**
 * Streaming reader for Apple Health's export.xml. The file can be several GB, so it's fed in
 * text chunks and never held in memory whole. Only the elements we need are parsed:
 *   <Record type="…" …/>            (optionally with child elements, which are skipped)
 *   <Workout …> <WorkoutStatistics …/> … </Workout>   (or self-closing <Workout …/>)
 * Declarations (<?xml?>, <!DOCTYPE … [ … ]>, comments) are skipped.
 */

export interface HealthRecord {
  type: string;
  sourceName: string;
  unit: string;
  value: number;
  startDate: string;
  endDate: string;
}

export interface HealthWorkout {
  activityType: string;
  sourceName: string;
  duration: number | null;
  durationUnit: string;
  startDate: string;
  endDate: string;
  /** From totalEnergyBurned (older exports) or WorkoutStatistics ActiveEnergyBurned (iOS 16+). */
  energy: { value: number; unit: string } | null;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decode(s: string): string {
  if (!s.includes("&")) return s;
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    if (e[0] === "#") return String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITIES[e.toLowerCase()];
  });
}

export function parseAttributes(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([A-Za-z_][\w.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tag))) out[m[1]] = decode(m[2] ?? m[3] ?? "");
  return out;
}

/** Index of the '>' that closes the tag starting at `start`, ignoring '>' inside quotes; -1 if incomplete. */
function tagEnd(buf: string, start: number): number {
  let quote: string | null = null;
  for (let i = start + 1; i < buf.length; i++) {
    const c = buf[i];
    if (quote) {
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === ">") return i;
  }
  return -1;
}

const ENERGY_STAT = "HKQuantityTypeIdentifierActiveEnergyBurned";

export class HealthXmlReader {
  private buf = "";
  private workout: HealthWorkout | null = null;

  constructor(
    private readonly handlers: { record?: (r: HealthRecord) => void; workout?: (w: HealthWorkout) => void },
    private readonly recordTypes: ReadonlySet<string>,
  ) {}

  push(chunk: string): void {
    this.buf += chunk;
    let i = 0;
    for (;;) {
      const lt = this.buf.indexOf("<", i);
      if (lt === -1) {
        i = this.buf.length;
        break;
      }
      // Declarations and comments
      if (this.buf.startsWith("<!--", lt)) {
        const end = this.buf.indexOf("-->", lt + 4);
        if (end === -1) {
          i = lt;
          break;
        }
        i = end + 3;
        continue;
      }
      if (this.buf.startsWith("<!DOCTYPE", lt)) {
        // The internal subset [ … ] contains its own <!ELEMENT …> lines; skip to "]>" when present.
        const bracket = this.buf.indexOf("[", lt);
        const firstGt = this.buf.indexOf(">", lt);
        if (firstGt === -1) {
          i = lt;
          break;
        }
        if (bracket !== -1 && bracket < firstGt) {
          const end = this.buf.indexOf("]>", bracket);
          if (end === -1) {
            i = lt;
            break;
          }
          i = end + 2;
        } else i = firstGt + 1;
        continue;
      }
      const end = tagEnd(this.buf, lt);
      if (end === -1) {
        i = lt; // incomplete tag: wait for more data
        break;
      }
      this.handleTag(this.buf.slice(lt, end + 1));
      i = end + 1;
    }
    this.buf = this.buf.slice(i);
  }

  /** Call after the last chunk. Any unterminated tag is dropped. */
  end(): void {
    this.buf = "";
    this.workout = null;
  }

  private handleTag(tag: string): void {
    if (tag.startsWith("<Record ") || tag.startsWith("<Record\t") || tag.startsWith("<Record\n")) {
      const typeMatch = /\btype="([^"]+)"/.exec(tag);
      if (!typeMatch || !this.recordTypes.has(typeMatch[1])) return; // cheap filter before full parse
      const a = parseAttributes(tag);
      const value = Number(a.value);
      if (!Number.isFinite(value)) return;
      this.handlers.record?.({
        type: a.type,
        sourceName: a.sourceName ?? "",
        unit: a.unit ?? "",
        value,
        startDate: a.startDate ?? "",
        endDate: a.endDate ?? "",
      });
      return;
    }
    if (tag.startsWith("<Workout ") || tag.startsWith("<Workout\n") || tag.startsWith("<Workout\t")) {
      const a = parseAttributes(tag);
      const total = Number(a.totalEnergyBurned);
      const w: HealthWorkout = {
        activityType: a.workoutActivityType ?? "",
        sourceName: a.sourceName ?? "",
        duration: a.duration !== undefined && Number.isFinite(Number(a.duration)) ? Number(a.duration) : null,
        durationUnit: a.durationUnit ?? "min",
        startDate: a.startDate ?? "",
        endDate: a.endDate ?? "",
        energy: a.totalEnergyBurned !== undefined && Number.isFinite(total) ? { value: total, unit: a.totalEnergyBurnedUnit ?? "kcal" } : null,
      };
      if (tag.endsWith("/>")) this.handlers.workout?.(w);
      else this.workout = w;
      return;
    }
    if (this.workout && tag.startsWith("<WorkoutStatistics")) {
      const a = parseAttributes(tag);
      const sum = Number(a.sum);
      if (a.type === ENERGY_STAT && Number.isFinite(sum)) this.workout.energy = { value: sum, unit: a.unit ?? "kcal" };
      return;
    }
    if (this.workout && tag.startsWith("</Workout")) {
      this.handlers.workout?.(this.workout);
      this.workout = null;
    }
  }
}
