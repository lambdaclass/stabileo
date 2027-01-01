import { describe, expect, it } from 'vitest';
import { generateTruss, DEFAULT_TRUSS_PARAMS, type TrussParams } from '../../../engine/generators/truss-topology';
import { APP_SHAPE, atlasTable, type AtlasTypology } from '../atlas';
import { shapeInput } from '../shapes';

type P = readonly [number, number];
type Bar = readonly [P, P];

/** The trusses as the study's own program lays them out (`barrido-reticulados`, `parallel_chord` and `gable`), written from its geometry and not from the generator's. */
function studied(typ: AtlasTypology, span: number, n: number, depth: number, slopeDeg: number): Bar[] {
  const pitched = typ.startsWith('trapecial') || typ.startsWith('triangular'), pointed = typ.startsWith('triangular');
  const tan = pitched ? Math.tan((slopeDeg * Math.PI) / 180) : 0, end = depth - (span / 2) * tan;
  const x = (i: number) => (i * span) / n;
  const low = (i: number): P => [x(i), 0], high = (i: number): P => [x(i), Math.max(0, end + tan * Math.min(x(i), span - x(i)))];
  const bars: Bar[] = [];
  for (let i = 0; i < n; i++) bars.push([low(i), low(i + 1)], [high(i), high(i + 1)]);
  for (let i = 0; i <= n; i++) if (!pointed || (i > 0 && i < n)) bars.push([low(i), high(i)]);
  for (let i = 0; i < n; i++) {
    if (pointed && (i === 0 || i === n - 1)) continue;
    const descends = typ === 'warren_v' ? i % 2 === 1 : typ.endsWith('pratt') === i < n / 2;
    bars.push(descends ? [high(i), low(i + 1)] : [low(i), high(i + 1)]);
  }
  return bars;
}

const NEAR_M = 0.002;
const same = ([a, b]: Bar, [c, d]: Bar) => {
  const at = (p: P, q: P) => Math.hypot(p[0] - q[0], p[1] - q[1]) < NEAR_M;
  return (at(a, c) && at(b, d)) || (at(a, d) && at(b, c));
};
/** The bars of one truss the other does not have, each matched once. */
function unmatched(a: readonly Bar[], b: readonly Bar[]): Bar[] {
  const left = [...b];
  return a.filter((x) => { const k = left.findIndex((y) => same(x, y)); if (k >= 0) left.splice(k, 1); return k < 0; });
}

function generated(call: Record<string, unknown>, span: number): Bar[] {
  const p = { ...DEFAULT_TRUSS_PARAMS, plateauM: 0, spanM: span, kind: call.kind, webPattern: call.web, panelsPerHalf: call.panels_per_half, depthM: call.depth_m ?? 1, riseM: call.rise_m ?? 1, endDepthM: call.end_depth_m ?? 0 } as TrussParams;
  const t = generateTruss(p);
  return t.members.map((m) => [[t.nodes[m.a]!.x, t.nodes[m.a]!.z], [t.nodes[m.b]!.x, t.nodes[m.b]!.z]] as const);
}

describe('the trusses the app builds from the study are the ones studied', () => {
  const cases: Array<[AtlasTypology, number, number, number, number]> = [
    ['pratt', 24, 10, 2.4, 0], ['howe', 30, 14, 2.5, 0], ['warren_v', 36, 12, 3.5, 0], ['warren_v', 24, 14, 2, 0],
    ['trapecial_pratt', 24, 10, 2.5, 5], ['trapecial_howe', 30, 12, 4, 10],
    ['triangular_pratt', 18, 8, 9 * Math.tan(Math.PI / 12), 15], ['triangular_howe', 24, 12, 12 * Math.tan(Math.PI / 9), 20],
  ];
  it.each(cases)('%s, %d m in %d panels: bar by bar, at the same place', (typ, span, n, depth, slope) => {
    const call = shapeInput({ spanM: span, ...(slope ? { roofSlopeDeg: slope } : {}) }, APP_SHAPE[typ]!, depth, n)!;
    const app = generated(call, span), study = studied(typ, span, n, depth, slope);
    expect(unmatched(study, app)).toEqual([]);
    expect(unmatched(app, study)).toEqual([]);
  });

  it('reads the plain Warren, the K and the Fink and offers to build none of them', () => {
    expect(Object.entries(APP_SHAPE).filter(([, s]) => s === null).map(([k]) => k).sort()).toEqual(['fink', 'k', 'warren']);
    expect(new Set(atlasTable().typologies)).toEqual(new Set(Object.keys(APP_SHAPE)));
  });

  it('refuses a trapezoidal truss its slope leaves without an end to bear on', () => {
    expect(shapeInput({ spanM: 24, roofSlopeDeg: 10 }, APP_SHAPE.trapecial_pratt!, 2.2, 10)).toBeNull();
    expect(shapeInput({ spanM: 24, roofSlopeDeg: 10 }, APP_SHAPE.triangular_pratt!, 2.12, 10)).toMatchObject({ end_depth_m: 0 });
  });
});
