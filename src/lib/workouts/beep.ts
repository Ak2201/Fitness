/**
 * Rest-over beep with Web Audio. Browsers (iPhone Safari especially) only allow sound after a tap,
 * so primeBeep() runs on the ✓ tap and beep() plays later from the timer. No-ops where unsupported.
 */
type Ctx = AudioContext;
let ctx: Ctx | null = null;

function context(): Ctx | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try {
    ctx ??= new AC();
    return ctx;
  } catch {
    return null;
  }
}

export function primeBeep(): void {
  const c = context();
  if (c && c.state === "suspended") void c.resume().catch(() => {});
}

/** Two short tones. Respects the phone's silent switch on iPhone (Web Audio is muted by it). */
export function beep(): void {
  const c = context();
  if (!c || c.state !== "running") return;
  const t0 = c.currentTime;
  for (const [offset, freq] of [
    [0, 880],
    [0.22, 1175],
  ] as const) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t0 + offset);
    gain.gain.exponentialRampToValueAtTime(0.35, t0 + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + 0.18);
    osc.connect(gain).connect(c.destination);
    osc.start(t0 + offset);
    osc.stop(t0 + offset + 0.2);
  }
}
