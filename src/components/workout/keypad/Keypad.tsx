"use client";

import { Delete } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ComponentProps, type ReactNode, type RefObject } from "react";
import { buttonVariants } from "@/components/ui/button";
import { formatNumber, type WeightUnit } from "@/lib/units";
import { canStep, nextCell, plateStep, pressKey, stepValue, type KeypadKey, type KeypadKind } from "@/lib/workouts/keypad";
import { cn } from "@/lib/utils";
import { usePlateKit } from "../PlateSettings";

/**
 * The app's own number keypad for the set logger (Phase 16; More → Workout settings, keypad "app"). Tapping a weight,
 * reps, time or distance cell opens it at the bottom of the screen instead of the phone keyboard (the cells get
 * inputmode "none"). It is not modal: the page stays live behind it so Next can move along the rows. Keys keep focus
 * in the cell when tapped, but are real buttons with labels, so keyboard and screen reader users can reach them;
 * Escape or Done closes it and puts focus back on the cell. A hardware keyboard still types into the cell as usual.
 */

interface CellMeta {
  kind: KeypadKind;
  unit: WeightUnit;
  value: string;
  placeholder: string;
  label: string;
  onValue: (text: string) => void;
}
interface Cell {
  meta: RefObject<CellMeta>;
  el: RefObject<HTMLInputElement | null>;
}
interface KeypadApi {
  activeId: string | null;
  register: (id: string, cell: Cell) => () => void;
  open: (id: string) => void;
  close: (returnFocus: boolean) => void;
  /** Moves keyboard focus onto the first key (Tab from the open cell). */
  focusKeys: () => void;
}
/** What the keypad shows for the open cell (kind, unit and label don't change while it is open). */
interface Active {
  id: string;
  kind: KeypadKind;
  unit: WeightUnit;
  label: string;
}

const KeypadContext = createContext<KeypadApi | null>(null);

const reduceMotion = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Mount once around a logger screen. With `enabled` false nothing changes: cells render as plain inputs. */
export function KeypadProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  if (!enabled) return <>{children}</>;
  return <KeypadHost>{children}</KeypadHost>;
}

function KeypadHost({ children }: { children: ReactNode }) {
  const cells = useRef(new Map<string, Cell>());
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<Active | null>(null);
  const activeId = active?.id ?? null;
  const [fresh, setFresh] = useState(false);
  const [said, setSaid] = useState("");
  const panelId = useId();
  const kg = usePlateKit("kg").plates;
  const lb = usePlateKit("lb").plates;
  const steps = useMemo(() => ({ kg: plateStep(kg, "kg"), lb: plateStep(lb, "lb") }), [kg, lb]);

  const register = useCallback((id: string, cell: Cell) => {
    cells.current.set(id, cell);
    return () => {
      cells.current.delete(id);
      setActive((a) => (a?.id === id ? null : a));
    };
  }, []);
  const open = useCallback((id: string) => {
    const cell = cells.current.get(id);
    if (!cell) return;
    const { kind, unit, label } = cell.meta.current;
    setActive({ id, kind, unit, label });
    setFresh(true);
    setSaid("");
    const el = cell.el.current;
    // Keep the cell clear of the keypad (the spacer below the page makes room for the last rows).
    requestAnimationFrame(() => el?.scrollIntoView?.({ block: "center", behavior: reduceMotion() ? "auto" : "smooth" }));
  }, []);
  const activeRef = useRef<string | null>(null);
  useEffect(() => {
    activeRef.current = activeId;
  }, [activeId]);
  const close = useCallback((returnFocus: boolean) => {
    const el = activeRef.current ? cells.current.get(activeRef.current)?.el.current : null;
    setActive(null);
    if (returnFocus) el?.focus({ preventScroll: true });
  }, []);
  const focusKeys = useCallback(() => panel.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus(), []);

  // Escape anywhere closes it; focus moving to something that is neither a cell nor a key closes it too.
  useEffect(() => {
    if (!activeId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) {
        e.preventDefault();
        close(true);
      }
    };
    // The keypad must always edit the cell that has focus: focus landing on another cell (Shift+Tab, the logger moving
    // to the next set after ✓) moves the keypad there; focus going anywhere else closes it.
    const onFocus = (e: FocusEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t || panel.current?.contains(t)) return;
      const cellId = t.closest?.<HTMLElement>("[data-keypad-cell]")?.dataset.keypadCell;
      if (cellId === activeId) return;
      if (cellId && cells.current.has(cellId)) open(cellId);
      else setActive(null);
    };
    // iPhone Safari doesn't focus buttons on tap, so a tap outside the keypad and the cells (✓, Finish, a menu) closes it too.
    const onPointer = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t || panel.current?.contains(t) || t.closest?.("[data-keypad-cell]")) return;
      setActive(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [activeId, close, open]);
  // Next keeps a page it has left mounted but hidden (effects cleaned up): don't leave the keypad up over the next screen.
  useEffect(() => () => setActive(null), []);

  // Values are read from the cell when a key is pressed (they change on every keystroke).
  const edit = (change: (m: CellMeta) => string) => {
    const cell = activeId ? cells.current.get(activeId) : undefined;
    if (!cell) return;
    const text = change(cell.meta.current);
    cell.meta.current.onValue(text);
    cell.meta.current = { ...cell.meta.current, value: text }; // quick taps before the next render build on this
    setFresh(false);
    setSaid(text === "" ? "Empty" : text);
  };
  const press = (key: KeypadKey) => edit((m) => pressKey(m.value, key, m.kind, fresh));
  const step = (sign: 1 | -1) => edit((m) => stepValue(m.value, m.placeholder, sign * (m.kind === "weight" ? steps[m.unit] : 1), m.kind));
  const goNext = () => {
    if (!activeId) return;
    const ids = [...(root.current?.querySelectorAll<HTMLInputElement>("[data-keypad-cell]") ?? [])]
      .filter((el) => !el.disabled)
      .map((el) => el.dataset.keypadCell ?? "");
    const next = nextCell(ids, activeId);
    if (!next) return close(true);
    cells.current.get(next)?.el.current?.focus({ preventScroll: true });
    open(next);
  };

  const api = useMemo(() => ({ activeId, register, open, close, focusKeys }), [activeId, register, open, close, focusKeys]);
  const meta = active;
  const stepSize = meta && canStep(meta.kind) ? (meta.kind === "weight" ? steps[meta.unit] : 1) : null;
  const stepName = (sign: string) => (meta?.kind === "weight" ? `${sign} ${formatNumber(stepSize ?? 0)} ${meta.unit}` : `${sign} 1 rep`);
  const keep = (e: React.PointerEvent | React.MouseEvent) => e.preventDefault(); // a tap must not take focus from the cell
  const key = "h-12 rounded-lg bg-surface-2 text-xl font-semibold text-foreground tabular-nums transition-colors duration-(--dur-fast) hover:bg-surface-3 active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-40 motion-reduce:active:scale-100";

  return (
    <KeypadContext.Provider value={api}>
      <div ref={root} className="contents">
        {children}
      </div>
      {meta && (
        <>
          <div aria-hidden className="h-72" />
          <div
            ref={panel}
            id={panelId}
            role="group"
            aria-label="Number keypad"
            onPointerDown={keep}
            onMouseDown={keep}
            className="fixed inset-x-0 bottom-0 z-50 border-t border-border/70 bg-card px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.25)] animate-slide-up md:left-60"
          >
            <div className="mx-auto grid max-w-md gap-2">
              <p className="truncate text-[13px] leading-[18px] text-muted-foreground">{meta.label}</p>
              <p className="sr-only" aria-live="polite">
                {said}
              </p>
              <div className="grid grid-cols-4 gap-2">
                {(["1", "2", "3"] as const).map((d) => (
                  <button key={d} type="button" className={key} onClick={() => press(d)}>
                    {d}
                  </button>
                ))}
                {stepSize !== null ? (
                  <button type="button" className={cn(key, "text-base")} onClick={() => step(-1)} aria-label={stepName("Minus")}>
                    −{formatNumber(stepSize)}
                  </button>
                ) : (
                  <span aria-hidden />
                )}
                {(["4", "5", "6"] as const).map((d) => (
                  <button key={d} type="button" className={key} onClick={() => press(d)}>
                    {d}
                  </button>
                ))}
                {stepSize !== null ? (
                  <button type="button" className={cn(key, "text-base")} onClick={() => step(1)} aria-label={stepName("Plus")}>
                    +{formatNumber(stepSize)}
                  </button>
                ) : (
                  <span aria-hidden />
                )}
                {(["7", "8", "9"] as const).map((d) => (
                  <button key={d} type="button" className={key} onClick={() => press(d)}>
                    {d}
                  </button>
                ))}
                <button type="button" className={cn(buttonVariants({ variant: "secondary" }), "h-12 text-base")} onClick={goNext}>
                  Next
                </button>
                {meta.kind === "duration" ? (
                  <button type="button" className={key} onClick={() => press(":")} aria-label="Colon (minutes:seconds)">
                    :
                  </button>
                ) : (
                  <button type="button" className={key} onClick={() => press(".")} disabled={meta.kind === "reps"} aria-label="Decimal point">
                    .
                  </button>
                )}
                <button type="button" className={key} onClick={() => press("0")}>
                  0
                </button>
                <button type="button" className={cn(key, "grid place-items-center")} onClick={() => press("backspace")} aria-label="Delete last digit">
                  <Delete className="size-6" aria-hidden />
                </button>
                <button type="button" className={cn(buttonVariants({ variant: "default" }), "h-12 text-base")} onClick={() => close(true)}>
                  Done
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </KeypadContext.Provider>
  );
}

/**
 * A set logger cell. Without the app keypad (or outside a provider) it is exactly the `<input>` it was. With it, the
 * cell is a text field with inputmode "none" (a number field would wipe "12." while typing a decimal) that opens the
 * keypad when tapped; label, value and onChange stay the same, so typing on a hardware keyboard still works.
 */
export function KeypadCell({
  kind,
  unit,
  onValue,
  ...input
}: ComponentProps<"input"> & { kind: KeypadKind; unit: WeightUnit; onValue: (text: string) => void }) {
  const kp = useContext(KeypadContext);
  const id = useId();
  const el = useRef<HTMLInputElement>(null);
  const meta = useRef<CellMeta>({ kind, unit, value: String(input.value ?? ""), placeholder: input.placeholder ?? "", label: input["aria-label"] ?? "", onValue });
  useEffect(() => {
    meta.current = { kind, unit, value: String(input.value ?? ""), placeholder: input.placeholder ?? "", label: input["aria-label"] ?? "", onValue };
  });
  const register = kp?.register;
  useEffect(() => (register ? register(id, { meta, el }) : undefined), [register, id]);

  if (!kp) return <input {...input} />;
  const active = kp.activeId === id;
  return (
    <input
      {...input}
      ref={el}
      type="text"
      inputMode="none"
      step={undefined}
      min={undefined}
      autoComplete="off"
      data-keypad-cell={id}
      data-keypad-active={active || undefined}
      className={cn(input.className, active && "ring-2 ring-ring")}
      onClick={(e) => {
        input.onClick?.(e);
        if (!input.disabled && !input.readOnly) kp.open(id);
      }}
      onKeyDown={(e) => {
        input.onKeyDown?.(e);
        if (e.key === "Escape" && active) {
          e.preventDefault();
          kp.close(false);
        } else if (e.key === "Tab" && !e.shiftKey && active) {
          e.preventDefault();
          kp.focusKeys();
        }
      }}
    />
  );
}
