/** Spans of a line on columns, designed one by one under combinations that pull or press them along their axis. */
import { beamRow, type BeamDemand, type BeamEnd, type SectionEnv } from '../../beam-row';
import { makeFmt } from '../../format';

export const fmt = makeFmt('.');
export const bctx = { mat: { fc: 30, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };

type K = { sag: number; hog: number; n: number };
export function pulled(spans: number, L: number, h: number, half: number, ks: K[], tu: number) {
  const src = (c: number, x: number) => ({ combo: `U${c}`, x });
  const at = (k: number, t: number, { sag, hog }: K) => {
    const hs = k === 0 ? 0.35 * hog : hog, he = k === spans - 1 ? 0.35 * hog : hog, f = sag + (hs + he) / 2;
    return { m: f * 4 * t * (1 - t) - hs - (he - hs) * t, v: (f * 4 * (1 - 2 * t) - (he - hs)) / L };
  };
  const end: BeamEnd = { kind: 'column', half }, mid: BeamEnd = { kind: 'column', half: 0.2 };
  return Array.from({ length: spans }, (_, k) => {
    const env = (t: number): SectionEnv => {
      const r = ks.map((q, c) => ({ c, n: q.n, m: at(k, t, q).m })), p = r.reduce((w, x) => (x.m > w.m ? x : w)), g = r.reduce((w, x) => (x.m < w.m ? x : w));
      return { x: t * L, pos: { value: Math.max(0, p.m), source: src(p.c, t * L) }, neg: { value: Math.max(0, -g.m), source: src(g.c, t * L) }, nPos: p.n, nNeg: g.n } as never;
    };
    const ts = Array.from({ length: 33 }, (_, i) => i / 32), vmax = Math.max(...ks.map((q) => Math.max(Math.abs(at(k, 0, q).v), Math.abs(at(k, 1, q).v))));
    const d = {
      key: `beam:1:${k}`, name: `V1-${k + 1}`, level: 'N1', length: L, b: 0.25, h, start: env(0), span: env(0.5), end: env(1), negAny: { value: 0 }, nNegAny: 0,
      vu: { value: vmax }, nAtV: Math.min(...ks.map((q) => q.n)), tu: { value: tu },
      combos: ks.map((q, c) => ({ combo: `U${c}`, mStart: at(k, 0, q).m, mSpan: at(k, 0.5, q).m, mEnd: at(k, 1, q).m, vu: Math.abs(at(k, 0, q).v), tu, nStart: q.n, nSpan: q.n, nEnd: q.n, nAtV: q.n, stations: ts.map((t) => ({ x: t * L, m: at(k, t, q).m, v: at(k, t, q).v, n: q.n, t: tu })) })),
      env: ts.map((t) => { const e = env(t); return { x: t * L, pos: e.pos.value, neg: e.neg.value, v: Math.max(...ks.map((q) => Math.abs(at(k, t, q).v))), t: tu, nPos: e.nPos, nNeg: e.nNeg }; }),
      supportHalf: { start: k === 0 ? half : 0.2, end: k === spans - 1 ? half : 0.2 }, ends: { start: k === 0 ? end : mid, end: k === spans - 1 ? end : mid },
      line: { group: 1, index: k, spans, startNode: k + 1, endNode: k + 2, lineName: 'V1' },
    } as never as BeamDemand;
    return beamRow(d, bctx as never, undefined, fmt);
  });
}
