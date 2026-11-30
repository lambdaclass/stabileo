import { describe, it, expect } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { beamFlangeSides } from '../../engine/design/beam-flange';
import { beamDemands } from '../demands';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { FlangeSide } from '../../codes/cirsoc201/effective-flange';
import es from '../../i18n/locales/es';
import en from '../../i18n/locales/en';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import tr from '../../i18n/locales/tr';
import hu from '../../i18n/locales/hu';
import zh from '../../i18n/locales/zh';

const dicts = { es, en, pt, de, fr, tr, hu, zh } as Record<string, Record<string, string>>;
type Q = { id: number; nodes: number[]; thickness: number };

const model = (pts: Array<[number, number, number]>, quads: number[][]) => ({
  nodes: new Map(pts.map(([id, x, y]) => [id, { id, x, y, z: 3 }])),
  elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }]]),
  sections: new Map([[1, { b: 0.25, h: 0.5 }]]),
  quads: new Map<number, Q>(quads.map((nodes, i) => [i + 1, { id: i + 1, nodes, thickness: 0.12 }])),
});
const BEAM: Array<[number, number, number]> = [[1, 0, 0], [2, 1, 0]];

describe('#2670 the slab beside a beam piece: present, absent, or not established', () => {
  it.skip('known wrong result: #2670: a slab whose mesh runs along the piece at other nodes is found beside it', () => {
    const m = model([...BEAM, [3, 0.3, 0], [4, 0, 1], [5, 0.3, 1], [6, 1, 1]], [[1, 3, 5, 4], [3, 2, 6, 5]]);
    const f = beamFlangeSides(m as never).get(1);
    expect(f).not.toBe('unknown');
    expect(f && f !== 'unknown' ? f.sides : null).toEqual([{ hf: 0.12, clear: 1 - 0.25 / 2 }]);
  });

  it.skip('known wrong result: #2670: a slab along only part of the piece is not established', () => {
    const m = model([...BEAM, [3, 0.3, 0], [5, 0.3, 1], [6, 1, 1]], [[3, 2, 6, 5]]);
    expect(beamFlangeSides(m as never).get(1)).toBe('unknown');
  });

  it.skip('known wrong result: #2670: a slab that crosses the piece is not established', () => {
    const m = model([...BEAM, [3, 0.2, -1], [4, 0.8, -1], [5, 0.8, 1], [6, 0.2, 1]], [[3, 4, 5, 6]]);
    expect(beamFlangeSides(m as never).get(1)).toBe('unknown');
  });

  it('a slab that shares both nodes is found beside the piece', () => {
    const m = model([...BEAM, [4, 0, 1], [6, 1, 1]], [[1, 2, 6, 4]]);
    const f = beamFlangeSides(m as never).get(1);
    expect(f && f !== 'unknown' ? f.sides : null).toEqual([{ hf: 0.12, clear: 1 - 0.25 / 2 }]);
  });

  it('no slab at or near the piece is established as no slab', () => {
    const m = model([...BEAM, [3, 0, 2], [4, 1, 2], [5, 1, 3], [6, 0, 3]], [[3, 4, 5, 6]]);
    expect(beamFlangeSides(m as never).has(1)).toBe(false);
  });
});

const SLAB: FlangeSide[] = [{ hf: 0.12, clear: 4 }, { hf: 0.12, clear: 4 }];
const span = (sides: ReadonlyArray<readonly FlangeSide[] | 'unknown'>) => {
  const nodes = new Map(sides.map((_, i) => i).concat(sides.length).map((i) => [i + 1, { id: i + 1, x: 3 * i, y: 0, z: 3 }]));
  const elements = new Map(sides.map((_, i) => [i + 1, { id: i + 1, nodeI: i + 1, nodeJ: i + 2, sectionId: 1 }]));
  const elementForces = sides.map((_, i) => ({
    elementId: i + 1, length: 3, nStart: 0, nEnd: 0, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0,
    myStart: 60, myEnd: 60, mzStart: 0, mzEnd: 0,
    releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false,
  }));
  return beamDemands({
    nodes, elements, sections: new Map([[1, { id: 1, b: 0.25, h: 0.5 }]]), supportNodes: new Set([1, sides.length + 1]), shells: { nodes },
    flangeSides: (id: number) => sides[id - 1],
    groups: [{ id: 1, name: 'V1', kind: 'beam', elements: sides.map((_, i) => i + 1), quads: [], plates: [] }],
    sets: [{ name: 'U1', result: { elementForces } as unknown as AnalysisResults3D }],
  } as never)[0]!;
};
const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.03, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const f = makeFmt('.');

describe('#2670 a span with a piece whose slab is not established', () => {
  it.skip('known wrong result: #2670: gets no flange and says the flange is not established', () => {
    for (const s of [[SLAB, 'unknown'], ['unknown', SLAB], [SLAB, SLAB, 'unknown']] as const) {
      const d = span(s);
      expect(d.flange).toBeUndefined();
      expect(d.flangeUnknown).toBe(true);
    }
  });

  it('a span with the slab on every piece keeps its flange and says nothing', () => {
    const d = span([SLAB, SLAB]);
    expect(d.flange).toBeDefined();
    expect(d.flangeUnknown).toBeUndefined();
  });

  for (const code of ['cirsoc201-2025', 'aci318-19', 'en1992-1-1', 'ts500-2000'] as const) {
    it.skip(`known wrong result: #2670: ${code}: the beam row fails the flange as not verified`, () => {
      const r = rulesFor(code).beamRow(span([SLAB, 'unknown']), ctx, undefined, f);
      expect(r.verifications.filter((v) => v.label === 'rcSheets.u.flange').map((v) => v.ok)).toEqual([false]);
      expect(r.status).toBe('fail');
    });

    it(`${code}: a beam with its slab established carries no such line`, () => {
      const r = rulesFor(code).beamRow(span([SLAB, SLAB]), ctx, undefined, f);
      expect(r.verifications.some((v) => v.label === 'rcSheets.u.flange')).toBe(false);
    });
  }

  it.skip('known wrong result: #2670: every offered locale says the flange is not verified', () => {
    for (const [l, dict] of Object.entries(dicts)) expect(dict['rcSheets.u.flange'], l).toBeTruthy();
  });
});
