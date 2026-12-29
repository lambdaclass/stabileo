export type Box = { x0: number; z0: number; x1: number; z1: number };
export type Pad = { l: number; r: number; t: number; b: number };

/** Metres to pixels and back, with one scale in both directions and z upward. */
export type Frame = {
  s: number; width: number; height: number;
  x: (m: number) => number; z: (m: number) => number;
  mx: (px: number) => number; mz: (px: number) => number;
};

export function fitFrame(box: Box, width: number, height: number, pad: Pad): Frame {
  const w = Math.max(1, width - pad.l - pad.r), h = Math.max(1, height - pad.t - pad.b);
  const bw = Math.max(1e-9, box.x1 - box.x0), bh = Math.max(1e-9, box.z1 - box.z0);
  const s = Math.min(w / bw, h / bh);
  const ox = pad.l + (w - s * bw) / 2 - s * box.x0;
  const oz = pad.t + (h + s * bh) / 2 + s * box.z0;
  return { s, width, height, x: m => ox + s * m, z: m => oz - s * m, mx: px => (px - ox) / s, mz: px => (oz - px) / s };
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** `v` on the grid of `step`, or on the nearest of `targets` when it is within `reach`. */
export function snap(v: number, step: number, targets: readonly number[] = [], reach = step): number {
  let best: number | null = null;
  for (const t of targets) if (Math.abs(t - v) <= reach && (best === null || Math.abs(t - v) < Math.abs(best - v))) best = t;
  return best ?? Number((Math.round(v / step) * step).toPrecision(12));
}

/** A round grid step of about `px` pixels. */
export function gridStep(frame: Pick<Frame, 's'>, px = 6): number {
  const raw = px / frame.s;
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map(k => k * p).find(v => v >= raw * (1 - 1e-9))!;
}
