/** How the phone's bottom sheet answers a finger. Heights in hundredths of the window, speeds in hundredths per second, up positive. */
export const SHEET_MIN = 22;
export const SHEET_MAX = 86;
/** Let go this far under the lowest height, it closes. */
const CLOSE_UNDER = 6;
/** The speed that makes a release a flick. */
const FLICK = 60;

/** The height under the finger: as dragged between the ends, and giving a third past them. */
export function dragged(raw: number): number {
  if (raw > SHEET_MAX) return SHEET_MAX + Math.min(4, (raw - SHEET_MAX) / 3);
  if (raw < SHEET_MIN) return Math.max(4, SHEET_MIN - (SHEET_MIN - raw) / 1.5);
  return raw;
}

/** Where a sheet let go at `raw` rests: a flick goes to the next stop its way, or closes past the lowest; a slow release stays put. */
export function restAt(raw: number, speed: number, initial: number, closable: boolean): number | 'close' {
  if (closable && raw < SHEET_MIN - CLOSE_UNDER && speed < FLICK) return 'close';
  const at = Math.min(SHEET_MAX, Math.max(SHEET_MIN, raw));
  if (Math.abs(speed) < FLICK) return at;
  const stops = [SHEET_MIN, Math.min(SHEET_MAX, Math.max(SHEET_MIN, initial)), SHEET_MAX];
  if (speed > 0) return stops.find((s) => s > at + 1) ?? SHEET_MAX;
  const down = stops.filter((s) => s < at - 1).pop();
  return down ?? (closable ? 'close' : SHEET_MIN);
}

/** The speed at the end of a drag from its last samples, those of its final 80 ms. */
export function speedOf(samples: ReadonlyArray<{ t: number; vh: number }>): number {
  const last = samples[samples.length - 1];
  if (!last) return 0;
  const first = samples.find((s) => last.t - s.t <= 80)!;
  return last.t - first.t < 8 ? 0 : ((last.vh - first.vh) / (last.t - first.t)) * 1000;
}

/** A tap on the handle: all the way up, or back to where it opens. */
export const tapped = (vh: number, initial: number): number => (vh > (initial + SHEET_MAX) / 2 ? Math.max(SHEET_MIN, initial) : SHEET_MAX);

const REST_MS = 240;
/** Moves a value to `to`, slowing down, and says when it is there; the function returned stops it. Where less motion is asked for, at once. */
export function glide(from: number, to: number, set: (v: number) => void, done: () => void): () => void {
  if (Math.abs(to - from) < 0.5 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { set(to); done(); return () => {}; }
  let frame = 0;
  const start = performance.now();
  const step = (now: number) => {
    const p = Math.min(1, Math.max(0, (now - start) / REST_MS));
    set(from + (to - from) * (1 - (1 - p) ** 3));
    if (p < 1) frame = requestAnimationFrame(step); else done();
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}
