import { describe, it, expect } from 'vitest';
import { sheetsLeftOut, torsionThreshold, type CoverageGroup } from '../coverage';

const group = (id: number, kind: string, elements: number, shells = 0, name = `G${id}`): CoverageGroup => ({ id, name, kind, level: 'N1', elements, shells, memberKeys: Array.from({ length: elements + shells }, (_, i) => String(i)) });
const base = { groups: [] as CoverageGroup[], looseElements: 0, looseShells: 0, covered: [] as Array<{ key: string; members: string[] }>, code: 'aci318-19' as const, columns: [], defaultFc: 25 };

describe('what the sheets leave out', () => {
  it('nothing, when every physical element in concrete has a row and no column carries torsion', () => {
    const left = sheetsLeftOut({ ...base, groups: [group(1, 'beam', 3), group(2, 'column', 2), group(3, 'slab', 0, 12), group(4, 'wall', 0, 8)], covered: [{ key: 'beam:1:0', members: ['0', '1'] }, { key: 'beam:1:1', members: ['2'] }, ...[group(2, 'column', 2), group(3, 'slab', 0, 12), group(4, 'wall', 0, 8)].map(g => ({ key: g.kind + ':' + g.id, members: g.memberKeys }))] });
    expect(left).toEqual([]);
  });

  it('members in no physical element, bars and shells counted apart', () => {
    const left = sheetsLeftOut({ ...base, looseElements: 5, looseShells: 40 });
    expect(left).toEqual([{ reason: 'notPhysical', members: 5, kind: 'element' }, { reason: 'notPhysical', members: 40, kind: 'shell' }]);
  });

  it('a brace is a kind the sheets do not design; a beam or a wall they could not lay out is said apart', () => {
    const left = sheetsLeftOut({ ...base, groups: [group(1, 'brace', 2), group(2, 'beam', 4, 0, 'V7'), group(3, 'wall', 0, 6, 'M2'), group(4, 'column', 1)], covered: [{ key: 'column:4:0', members: ['0'] }] });
    expect(left.map((x) => [x.name, x.reason, x.members])).toEqual([['G1', 'kind', 2], ['V7', 'layout', 4], ['M2', 'layout', 6]]);
    expect(left[1]).toMatchObject({ level: 'N1', kind: 'beam' });
  });

  it('a group with nothing in concrete is no concern of the sheets, and a row of another family names no group', () => {
    expect(sheetsLeftOut({ ...base, groups: [group(1, 'beam', 0), group(2, 'column', 1)], covered: [{ key: 'punching:2:0', members: ['0'] }, { key: 'footing:2', members: ['0'] }] }))
      .toEqual([{ reason: 'layout', name: 'G2', level: 'N1', kind: 'column', members: 1 }]);
  });

  it('a designed element of a material with no f\'c is said to be designed with the one assumed', () => {
    const left = sheetsLeftOut({ ...base, groups: [{ ...group(1, 'beam', 2, 0, 'V1'), noFc: true }, { ...group(2, 'column', 1), noFc: true }], covered: [{ key: 'beam:1:0', members: ['0', '1'] }] });
    expect(left).toEqual([
      { reason: 'fcAssumed', name: 'V1', level: 'N1', kind: 'beam', members: 2, fc: 25 },
      { reason: 'layout', name: 'G2', level: 'N1', kind: 'column', members: 1 },
    ]);
  });

  it('a column carrying more torsion than may be neglected is named with its Tu and the limit; one below it is not', () => {
    const limit = torsionThreshold(0.3, 0.3, 25);
    expect(limit).toBeCloseTo(0.75 * 0.083 * 5 * 0.09 ** 2 / 1.2 * 1000, 9);
    const left = sheetsLeftOut({ ...base, columns: [{ name: 'C1', level: 'N0', b: 0.3, h: 0.3, fc: 25, axialMin: 0, tu: limit * 2 }, { name: 'C2', b: 0.3, h: 0.3, fc: 25, axialMin: 0, tu: limit * 0.9 }] });
    expect(left).toEqual([{ reason: 'torsion', name: 'C1', level: 'N0', kind: 'column', members: 1, tu: limit * 2, limit }]);
  });
});

describe('known wrong result: #2670 sheet coverage', () => {
  it('reports the uncovered analysis member even if two rows name the same covered member', () => {
    const left = sheetsLeftOut({ ...base, groups: [{ ...group(1, 'beam', 3), memberKeys: ['e7', 'e8', 'e9'] }], covered: [
      { key: 'beam:1:0', members: ['e7', 'e8'] }, { key: 'beam:1:1', members: ['e8'] },
    ] });
    expect(left).toEqual([{ reason: 'layout', name: 'G1', level: 'N1', kind: 'beam', members: 1 }]);
  });

  it.each(['cirsoc201-2025', 'aci318-19', 'en1992-1-1', 'bs-en1992-1-1', 'ts500-2000', 'is456-2000', 'nbr6118-2023', 'tcvn5574-2018', 'nsr10-c-2010', 'ds60-2011', 'e060-2009', 'ntc-concreto-2023', 'bnbc2020-concrete', 'sni2847-2019', 'ce2021-concrete', 'ntc2018-concrete'] as const)('reports unchecked torsion for %s without a proven exemption', code => {
    const column = { name: 'C', b: 0.3, h: 0.3, fc: 25, tu: 0.1 };
    for (const min of [-100, undefined, 0, 100]) {
      const left = sheetsLeftOut({ ...base, code, columns: [{ ...column, axialMin: min }] });
      const exempt = (code === 'cirsoc201-2025' || code === 'aci318-19') && min !== undefined && min >= 0;
      expect(left.map(x => x.reason)).toEqual(exempt ? [] : ['torsion']);
      if (!exempt) expect(left[0]?.limit).toBeUndefined();
    }
    expect(sheetsLeftOut({ ...base, code, columns: [{ ...column, tu: 0 }] })).toEqual([]);
  });
});
