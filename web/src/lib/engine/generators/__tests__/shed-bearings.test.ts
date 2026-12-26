import { describe, expect, it } from 'vitest';
import { DEFAULT_SHED_PARAMS, generateShed, type ShedParams } from '../shed';
import { TRUSS_KINDS } from '../truss-topology';

const cases = TRUSS_KINDS.flatMap((kind) => [false, true].flatMap((halfTruss) => (['solid', 'lattice'] as const).flatMap((columnKind) => [1, 2, 3].flatMap((spans) => [false, true].map((crane) => ({ kind, halfTruss, columnKind, spans, crane }))))));
const shed = (c: (typeof cases)[number], over: Partial<ShedParams> = {}) => generateShed({
  ...DEFAULT_SHED_PARAMS, spanM: 14, bayM: 5, frames: 3, clearHeightM: 7, columnKind: c.columnKind, spans: c.spans, truss: { ...DEFAULT_SHED_PARAMS.truss, kind: c.kind, halfTruss: c.halfTruss, riseM: 1.4, depthM: 1 },
  crane: c.crane ? { railHeightM: 5 } : null, ...over,
});

describe('a roof bears on its columns at both ends of every span', () => {
  it.each(cases.map((c) => [`${c.kind}${c.halfTruss ? ' of one slope' : ''} on ${c.columnKind} columns, ${c.spans} span(s)${c.crane ? ', with a crane' : ''}`, c] as const))('%s', (_n, c) => {
    const t = shed(c), climbs = c.halfTruss && (c.kind === 'rolledPortal' || c.kind === 'parallelChord');
    for (let k = 0; k <= c.spans; k++) {
      const heights = new Set([...(k < c.spans ? [7] : []), ...(k > 0 ? [climbs ? 8.4 : 7] : [])]);
      for (const z of heights) for (let f = 0; f < 3; f++) {
        const at = t.nodes.findIndex((n) => Math.abs(n.x - 14 * k) < 1e-6 && Math.abs(n.y - 5 * f) < 1e-6 && Math.abs(n.z - z) < 1e-6);
        expect(at, `a node at line ${k}, frame ${f}, ${z} m`).toBeGreaterThanOrEqual(0);
        const under = t.members.filter((m) => (m.a === at || m.b === at) && Math.min(t.nodes[m.a]!.z, t.nodes[m.b]!.z) < z - 1e-6 && Math.abs(t.nodes[m.a]!.x - t.nodes[m.b]!.x) < 1e-6 && t.nodes[m.a]!.y === t.nodes[m.b]!.y);
        expect(under.map((m) => m.role).filter((r) => r === 'column' || r === 'chord'), `a column under line ${k}, ${z} m`).toHaveLength(1);
      }
    }
    const joined = new Set(t.members.flatMap((m) => [m.a, m.b]));
    expect(t.nodes.filter((_, i) => !joined.has(i))).toEqual([]);
  });

  it('a column of variable depth keeps one taper to its top, cut where the lower roof bears', () => {
    const t = shed({ kind: 'rolledPortal', halfTruss: true, columnKind: 'solid', spans: 2, crane: false }, { variableColumns: true });
    const middle = t.members.filter((m) => m.role === 'column' && t.nodes[m.a]!.x === 14 && t.nodes[m.a]!.y === 0);
    expect(middle.map((m) => m.variableAt!.map((v) => +v.toFixed(6)))).toEqual([[0, +(7 / 8.4).toFixed(6)], [+(7 / 8.4).toFixed(6), 1]]);
  });

  it('a latticed column is one from its foot to its head, however high the roof bears on it', () => {
    const t = shed({ kind: 'parallelChord', halfTruss: true, columnKind: 'lattice', spans: 2, crane: false }), z = (i: number) => t.nodes[i]!.z;
    const own = t.members.filter((m) => m.ofColumn);
    expect(Math.max(...own.map((m) => Math.max(z(m.a), z(m.b))))).toBeCloseTo(8.4, 9);
    expect(t.members.filter((m) => !m.ofColumn && ['chord', 'post', 'diagonal'].includes(m.role)).every((m) => Math.min(z(m.a), z(m.b)) > 7 - 1e-6)).toBe(true);
  });
});
