import { describe, expect, it } from 'vitest';
import type { BeamDemand } from '../../beam-row';
import { hookNeed103 } from '../../../codes/inpres103/anchorage';
import { anchors103 } from '../anchor';

const mat = { fc: 30, fy: 420 }, covered = { side: 0.06, behind: 0.05 };

describe('hooks in the last column', () => {
  it('take INTI\'s table A.11 past the eight diameters where the bar yields', () => {
    const table = ([[12, 0.153], [16, 0.204], [20, 0.256], [25, 0.32]] as const);
    for (const [dia, ldh] of table) expect(hookNeed103(mat, dia, 0.7, covered), `Ø${dia}`).toBeCloseTo(ldh * 1.008 + (8 * dia) / 1000, 2);
  });
  it('start at the middle of a column of less than 16 diameters', () => {
    expect(hookNeed103(mat, 25, 0.7, covered) - hookNeed103(mat, 25, 0.35, covered)).toBeCloseTo(0.2 - 0.175, 9);
  });
  it('are eased by nothing with 59 mm beside them or 49 mm behind', () => {
    const plain = hookNeed103(mat, 16, 0.7);
    for (const site of [{ side: 0.059, behind: 0.05 }, { side: 0.06, behind: 0.049 }]) expect(hookNeed103(mat, 16, 0.7, site)).toBe(plain);
    expect(plain - 0.128).toBeCloseTo((hookNeed103(mat, 16, 0.7, covered) - 0.128) / 0.7, 9);
  });
  it('fit by the column, read only where the line ends', () => {
    const c = { mat, cover: 0.03, stirrupDia: 8 } as Parameters<typeof anchors103>[1];
    const beam = (half: number, line?: BeamDemand['line']) => ({ b: 0.3, ends: { start: { kind: 'column', half }, end: { kind: 'free', half: 0 } }, posts: { start: { name: 'C', b: 2 * half, h: 2 * half } }, line }) as unknown as BeamDemand;
    // Ø12 hooks 0.155 + 0.096 = 0.251 m into 0.35 − 0.054; Ø16, 0.206 + 0.128 = 0.334 m.
    expect([12, 16].map((dia) => anchors103(beam(0.175), c, dia))).toEqual([true, false]);
    expect(anchors103(beam(0.2), c, 16)).toBe(true);
    expect(anchors103(beam(0.175, { index: 1, spans: 3 } as BeamDemand['line']), c, 16)).toBe(true);
  });
});
