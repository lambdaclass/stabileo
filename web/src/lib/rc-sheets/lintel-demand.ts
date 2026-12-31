import type { BeamComboForces, BeamDemand, SectionEnv } from './beam-row';
import type { LintelDemand } from './wall-row';

const envAt = (x: number): SectionEnv => ({ x, pos: { value: 0 }, neg: { value: 0 }, nPos: 0, nNeg: 0 });

function take(env: SectionEnv, m: number, n: number, combo: string): void {
  if (m > env.pos.value) { env.pos = { value: m, source: { combo, x: env.x } }; env.nPos = n; }
  if (-m > env.neg.value) { env.neg = { value: -m, source: { combo, x: env.x } }; env.nNeg = n; }
}

/**
 * A lintel as the beam it spans as between the piers each side of its opening: its forces read at
 * the opening's edges, where it frames into them, and at its inner mesh line nearest mid-span. With
 * no inner line, the span takes the mean of its ends plus the simple span's V·L/4, as a uniform load
 * gives. Moments are sagging positive from the stresses' own sense, whichever face the cut is read on.
 */
export function lintelBeamDemand(l: LintelDemand, level?: string): BeamDemand {
  const L = l.span;
  const start = envAt(0), end = envAt(L), span = envAt(l.combos.find((c) => c.xSpan !== undefined)?.xSpan ?? L / 2);
  let vu = { value: 0 } as BeamDemand['vu'], nAtV = 0;
  const combos: BeamComboForces[] = l.combos.map((c) => {
    const mSpan = c.mSpan ?? (c.mStart + c.mEnd) / 2 + ((Math.abs(c.vStart) + Math.abs(c.vEnd)) / 2) * L / 4, nSpan = c.nSpan ?? (c.nStart + c.nEnd) / 2;
    take(start, c.mStart, c.nStart, c.combo);
    take(end, c.mEnd, c.nEnd, c.combo);
    take(span, mSpan, nSpan, c.combo);
    const v = Math.max(Math.abs(c.vStart), Math.abs(c.vEnd));
    const nV = Math.abs(c.vStart) >= Math.abs(c.vEnd) ? c.nStart : c.nEnd;
    if (v > vu.value) { vu = { value: v, source: { combo: c.combo, x: Math.abs(c.vStart) >= Math.abs(c.vEnd) ? 0 : L } }; nAtV = nV; }
    const xSpan = c.xSpan ?? L / 2, act = (x: number, m: number, n: number, at: number) => ({ x, m, n, v: at, t: 0, shear: true });
    return {
      stations: [act(0, c.mStart, c.nStart, Math.abs(c.vStart)), act(xSpan, mSpan, nSpan, v), act(L, c.mEnd, c.nEnd, Math.abs(c.vEnd))],
      combo: c.combo, ...(c.seismic ? { seismic: true } : {}), mStart: c.mStart, mSpan, mEnd: c.mEnd,
      mPos: Math.max(0, c.mStart, mSpan, c.mEnd), mNeg: Math.min(0, c.mStart, mSpan, c.mEnd),
      nStart: c.nStart, nSpan, nEnd: c.nEnd, v, nV, t: 0,
    };
  });
  const negAny = [start, span, end].reduce((a, e) => (e.neg.value > a.value ? e.neg : a), { value: 0 } as BeamDemand['negAny']);
  const nNegAny = [start, span, end].find((e) => e.neg === negAny)?.nNeg ?? 0;
  return {
    memberKeys: l.memberKeys, key: l.key, name: l.name, ...(level ? { level } : {}), coupling: true,
    length: L, b: l.thickness, h: l.depth, start, span, end, negAny, nNegAny, vu, nAtV, tu: { value: 0 }, combos,
    ends: { start: { kind: 'column', half: 0 }, end: { kind: 'column', half: 0 } }, supportHalf: { start: 0, end: 0 },
  };
}
