import { slabSpanInput, type SlabEdge, type SlabEdges } from '../deflection';
import type { Fmt } from '../format';
import type { SlabDemand } from '../slab-row';
import type { Ts500Mat } from './basis';

export interface SlabMinima { main: number; distribution: number; each: number; sum: number; crossTop: number }

/** 11.2.3 and 11.4.5: least ratios on the gross section, and `crossTop`, the least steel over the beams of a one-way panel's short sides, cm²/m (Ø8/200, Ø8/300 or Ø5/150 by the steel's grade). */
export function slabMinima(t: Ts500Mat): SlabMinima {
  const mild = t.fyk < 400;
  const area = (dia: number, spacing: number) => (Math.PI * dia * dia) / 4 / 100 / spacing;
  return { main: mild ? 0.003 : 0.002, distribution: 0.2, each: 0.0015, sum: mild ? 0.004 : 0.0035, crossTop: mild ? area(8, 0.2) : t.fyk < 500 ? area(8, 0.3) : area(5, 0.15) };
}

const held = (e: SlabEdge) => e.kind === 'beam' || e.kind === 'wall';
const across = (edges: SlabEdges, x: boolean): readonly SlabEdge[] => (x ? [edges.x0, edges.x1] : [edges.y0, edges.y1]);

/** 11.2.3: bars perpendicular to a one-way panel's main steel over the beams of its short sides; a panel whose edges are not known is taken to have them. */
export const crossesShortBeams = (edges: SlabEdges | undefined, mainIsX: boolean): boolean => !edges || across(edges, !mainIsX).some(held);

/** 11.2.3: a continuous one-way panel's edge support, which carries top steel of at least half the span's. */
export function edgeOfContinuous(edges: SlabEdges | undefined, mainIsX: boolean): boolean {
  if (!edges) return false;
  const ends = across(edges, mainIsX);
  return ends.some((e) => e.continuous) && ends.some((e) => !e.continuous && held(e));
}

export interface LeastThickness { h: number; formula: string; clause: string }

/** The least thickness of 11.2.2 (one-way), (11.1) (two-way on beams or walls) and 11.4.2 (flat slab without drops), on the clear span; edges not known count as discontinuous. */
export function leastThickness(d: Pick<SlabDemand, 'lx' | 'ly' | 'edges'>, span: { oneWay: boolean; mainIsX: boolean; cantilever?: { dir: 'x' | 'y'; length: number } }, f: Fmt): LeastThickness {
  if (span.cantilever) return { h: Math.max(0.08, span.cantilever.length / 12), formula: `ℓn/12 ≥ 80 mm; ℓn = ${f(span.cantilever.length)} m`, clause: '11.2.2' };
  if (span.oneWay) {
    const ends = d.edges ? across(d.edges, span.mainIsX) : [];
    const ln = (span.mainIsX ? d.lx : d.ly) - ends.reduce((s, e) => s + e.half, 0);
    const over = ends.some((e) => e.continuous) ? 30 : 25;
    return { h: Math.max(0.08, ln / over), formula: `ℓn/${over} ≥ 80 mm; ℓn = ${f(ln)} m`, clause: '11.2.2' };
  }
  const w = slabSpanInput({ lx: d.lx, ly: d.ly, oneWay: false }, d.edges).twoWay!;
  if (w.flat) return { h: Math.max(0.18, w.lnLong / 30), formula: `ℓn/30 ≥ 180 mm; ℓn = ${f(w.lnLong)} m`, clause: '11.4.2' };
  const m = w.lnLong / Math.max(w.lnShort, 1e-6);
  return {
    h: Math.max(0.08, (w.lnShort / (15 + 20 / m)) * (1 - w.continuousShare / 4)),
    formula: `ℓsn/(15 + 20/m)·(1 − αs/4) ≥ 80 mm (11.1); ℓsn = ${f(w.lnShort)} m, m = ${f(m)}, αs = ${f(w.continuousShare)}`, clause: '11.4.2',
  };
}
