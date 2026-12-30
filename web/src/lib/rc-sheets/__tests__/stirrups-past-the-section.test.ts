import { describe, expect, it } from 'vitest';
import { barArea } from '../bars';
import type { BeamContext, BeamDemand, BeamRow } from '../beam-row';
import { makeFmt } from '../format';
import { is456Rules } from '../is456';
import { nbr6118Rules } from '../nbr6118';
import { rulesFor } from '../codes';
import { ts500Rules } from '../ts500';

const f = makeFmt('.');
const CODES = {
  'ts500-2000': { row: ts500Rules.beamRow, over: 'rcSheets.ts500.v.shearMax' },
  'is456-2000': { row: is456Rules.beamRow, over: 'rcSheets.is456.v.shearMax' },
  'nbr6118-2023': { row: nbr6118Rules.beamRow, over: 'rcSheets.nbr6118.v.vrd2' },
  'e060-2009': { row: rulesFor('e060-2009').beamRow, over: 'rcSheets.aci08.v.ceiling' },
} as const;
type Code = keyof typeof CODES;

const env = (x: number, pos: number) => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: 0 }, nPos: 0, nNeg: 0 });
function design(code: Code, v: number, t: number): BeamRow {
  const demand = {
    key: 'beam:1:0', name: 'K1', length: 5, b: 0.25, h: 0.4, start: env(0, 0), span: env(2.5, 60), end: env(5, 0),
    negAny: { value: 0 }, nNegAny: 0, vu: { value: v }, nAtV: 0, tu: { value: t },
    combos: [{ combo: 'U', mStart: 0, mSpan: 60, mEnd: 0, mPos: 60, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v, nV: 0, t }], env: [],
  } as unknown as BeamDemand;
  const context = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' } as unknown as BeamContext;
  return CODES[code].row(demand, context, undefined, f);
}
const failing = (r: BeamRow) => r.verifications.filter((v) => !v.ok).map((v) => v.label);

describe.each(Object.keys(CODES) as Code[])('%s: stirrups of a beam its concrete cannot carry', (code) => {
  it('past the concrete’s limit in shear it fails for that, with stirrups that fit in the web', () => {
    const r = design(code, 700, 0);
    expect(r.status).toBe('fail');
    expect(failing(r)).toContain(CODES[code].over);
    expect(r.adopted.stirrups.legs).toBeLessThanOrEqual(6);
  });
  it('torsion no closed stirrup resists adds no inner legs, which take none of it', () => {
    const r = design(code, 60, 60);
    expect(r.status).toBe('fail');
    expect(r.adopted.stirrups.legs).toBe(2);
  });
  it('a beam within its limit gets legs until they verify', () => {
    const r = design(code, 200, 0);
    expect(failing(r)).toEqual([]);
    expect(r.adopted.stirrups.legs).toBeLessThanOrEqual(4);
  });
});

describe('TS 500: the longitudinal steel of torsion', () => {
  it('is raised on its own, with the stirrups the closed cage asks', () => {
    const context = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 14, 16, 20, 25], torsion: 'equilibrium' } as unknown as BeamContext;
    const demand = {
      key: 'beam:1:0', name: 'K1', length: 6, b: 0.3, h: 0.6, start: env(0, 0), span: env(3, 120), end: env(6, 0), negAny: { value: 0 }, nNegAny: 0, vu: { value: 120 }, nAtV: 0, tu: { value: 40 },
      combos: [{ combo: 'U', mStart: 0, mSpan: 120, mEnd: 0, mPos: 120, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 120, nV: 0, t: 40 }], env: [],
    } as unknown as BeamDemand;
    const r = ts500Rules.beamRow(demand, context, undefined, f);
    expect(r.status).toBe('ok');
    expect(r.adopted.torsionLong).toMatchObject({ count: 4, dia: 12, perSide: 2, faceLeast: 2 });
    expect(4 * barArea(12) + 2 * r.adopted.torsionLong!.onFace!).toBeGreaterThanOrEqual(r.req.al);
    expect(r.adopted.stirrups).toEqual({ dia: 8, legs: 2, spacing: 0.075 });
    expect(r.req.stirrupPerLeg).toBeLessThan((Math.PI * 0.64) / 4 / 0.075);
  });
});
