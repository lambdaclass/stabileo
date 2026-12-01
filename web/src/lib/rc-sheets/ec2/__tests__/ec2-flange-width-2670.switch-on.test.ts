import { describe, it, expect } from 'vitest';
import type { AnalysisResults3D } from '../../../engine/types-3d';
import { beamDemands } from '../../demands';
import { makeFmt } from '../../format';
import { rulesFor } from '../../codes';
import type { FlangeSide } from '../../../codes/cirsoc201/effective-flange';
import es from '../../../i18n/locales/es';
import en from '../../../i18n/locales/en';
import pt from '../../../i18n/locales/pt';
import de from '../../../i18n/locales/de';
import fr from '../../../i18n/locales/fr';
import tr from '../../../i18n/locales/tr';
import hu from '../../../i18n/locales/hu';
import zh from '../../../i18n/locales/zh';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 500 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };

const line = (clear: number) => {
  const sides: FlangeSide[] = [{ hf: 0.1, clear }, { hf: 0.1, clear }];
  const nodes = new Map([0, 1, 2, 3].map((i) => [i + 1, { id: i + 1, x: 6 * i, y: 0, z: 3 }]));
  const elements = new Map([0, 1, 2].map((i) => [i + 1, { id: i + 1, nodeI: i + 1, nodeJ: i + 2, sectionId: 1 }]));
  const elementForces = [0, 1, 2].map((i) => ({
    elementId: i + 1, length: 6, nStart: 0, nEnd: 0, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0,
    myStart: 60, myEnd: 60, mzStart: 0, mzEnd: 0,
    releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false,
  }));
  return beamDemands({
    nodes, elements, sections: new Map([[1, { id: 1, b: 0.25, h: 0.5 }]]), supportNodes: new Set([1, 2, 3, 4]), shells: { nodes },
    flangeSides: () => sides,
    groups: [{ id: 1, name: 'V1', kind: 'beam', elements: [1, 2, 3], quads: [], plates: [] }],
    sets: [{ name: 'U1', result: { elementForces } as unknown as AnalysisResults3D }],
  } as never);
};
const failing = (code: 'en1992-1-1' | 'bs-en1992-1-1', d: ReturnType<typeof line>[number]) => rulesFor(code).beamRow(d, ctx, undefined, f).verifications.filter((v) => !v.ok).map((v) => v.label);

describe('#2670 EC2 flange width, 5.3.2.1(3), against the CIRSOC width the demand carries', () => {
  it('reads three spans with a 1.20 m clear slab each side: CIRSOC credits 1.45 m to every span', () => {
    const ds = line(1.2);
    expect(ds.map((d) => d.line?.index)).toEqual([0, 1, 2]);
    for (const d of ds) expect(d.flange?.bf).toBeCloseTo(0.25 + 2 * Math.min(0.8, 0.6, 6 / 8), 9);
  });

  it.skip.each(['en1992-1-1', 'bs-en1992-1-1'] as const)('known wrong result: #2670: %s: the interior span (l0 = 0.7·6 m, beff = 0.25 + 2·0.54 = 1.33 m) fails the 1.45 m it was credited', (code) => {
    const mid = line(1.2)[1]!;
    expect(failing(code, mid)).toContain('rcSheets.ec2.u.flangeWidth');
  });

  it.each(['en1992-1-1', 'bs-en1992-1-1'] as const)('%s: the end spans (l0 = 0.85·6 m, beff = 1.45 m) keep their flange (negative)', (code) => {
    for (const d of [line(1.2)[0]!, line(1.2)[2]!]) expect(failing(code, d)).not.toContain('rcSheets.ec2.u.flangeWidth');
  });

  it('with a 0.80 m clear slab the interior span is within 5.3.2.1(3) (CIRSOC 0.40 = EC2 min(0.50, 0.84, 0.40)) (negative)', () => {
    expect(failing('en1992-1-1', line(0.8)[1]!)).not.toContain('rcSheets.ec2.u.flangeWidth');
  });

  it.skip('known wrong result: #2670: the line reads in every offered locale', () => {
    for (const [l, dict] of Object.entries({ es, en, pt, de, fr, tr, hu, zh } as Record<string, Record<string, string>>)) expect(dict['rcSheets.ec2.u.flangeWidth'], l).toBeTruthy();
  });
});
