import { formula, type ToolId } from '../../calculators';
import type { SpanId, SpanState } from './state';

export type Line = { what: 'moment' | 'shear' | 'deflection'; text: string; value: number };

const deflection = (id: ToolId, L: number, ei: number, load: number, position: number, uniform: boolean) => formula(id, { length: L, e: 1, i: ei / 1000, load, position, uniform, k: 1 }).value;

/** At the wall of a cantilever the largest of each effect happens at once for every load, so they add up. */
function cantilever(s: SpanState, ei: number): Line[] {
  const L = s.length, q = s.load, points = s.points.filter(p => p.p > 0), many = points.length > 1 ? 'Σ ' : '';
  const text = (even: string, point: string) => [q > 0 && even, points.length > 0 && many + point].filter(Boolean).join(' + ');
  const sum = (even: number, point: (p: number, a: number) => number) => (q > 0 ? even : 0) + points.reduce((total, p) => total + point(p.p, p.x), 0);
  return [
    { what: 'moment', text: text('q·L² ÷ 2', 'P·a'), value: sum(q * L * L / 2, (p, a) => p * a) },
    { what: 'shear', text: text('q·L', 'P'), value: sum(q * L, (p, a) => (a > 0 ? p : 0)) },
    { what: 'deflection', text: text('q·L⁴ ÷ 8EI', 'P·a²·(3L − a) ÷ 6EI'), value: sum(deflection('cantilever-beam', L, ei, q, L / 2, true), (p, a) => deflection('cantilever-beam', L, ei, p, a, false)) },
  ];
}

/** What the handbooks give for a cantilever, or for a beam on two supports under one load; null for more loads, whose effects peak at different places. `ei` in kN·m², values in kN, kN·m and m. */
export function handbook(id: SpanId, s: SpanState, ei: number): Line[] | null {
  const points = s.points.filter(p => p.p > 0), q = s.load, L = s.length;
  if (points.length === 0 && q === 0) return null;
  if (id === 'cantilever-beam') return cantilever(s, ei);
  if (points.length + (q > 0 ? 1 : 0) !== 1) return null;
  if (q > 0) return [
    { what: 'moment', text: 'q·L² ÷ 8', value: q * L * L / 8 }, { what: 'shear', text: 'q·L ÷ 2', value: q * L / 2 },
    { what: 'deflection', text: '5q·L⁴ ÷ 384EI', value: deflection(id, L, ei, q, L / 2, true) },
  ];
  const { p, x: a } = points[0], b = L - a;
  return [
    { what: 'moment', text: 'P·a·b ÷ L', value: p * a * b / L }, { what: 'shear', text: 'P·max(a, b) ÷ L', value: a > 0 && b > 0 ? p * Math.max(a, b) / L : 0 },
    { what: 'deflection', text: 'P·c·(L² − c²)^1.5 ÷ (9√3·L·EI),  c = min(a, b)', value: deflection(id, L, ei, p, a, false) },
  ];
}
