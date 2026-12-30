/** The beam rows of each code hold the compression bars they count on, and chapter 18 asks its least steel, its ratio and its joint. */
import { describe, expect, it } from 'vitest';
import { beamRow, type BeamContext, type BeamDemand, type BeamEnd, type SectionEnv } from '../beam-row';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { faceRule, jointBars, jointDepth } from '../seismic';
import type { SheetCode } from '../types';

const fmt = makeFmt('.');
const ctx = (o: Partial<BeamContext> = {}): BeamContext => ({ mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 6, diameters: [10, 12, 16, 20, 25], tieDiameters: [6, 8, 10, 12], torsion: 'equilibrium', ...o }) as BeamContext;
const column = (half: number): BeamEnd => ({ kind: 'column', half });

function beam(pos: number, neg: number, o: Partial<BeamDemand> = {}): BeamDemand {
  const L = 6, v = (4 * (pos + neg)) / L;
  const at = (x: number, p: number, n: number): SectionEnv => ({ x, pos: { value: p }, neg: { value: n }, nPos: 0, nNeg: 0 });
  return {
    key: 'beam:1:0', name: 'V1', length: L, b: 0.2, h: 0.4, start: at(0, 0, neg), span: at(3, pos, 0), end: at(6, 0, neg), negAny: { value: neg }, nNegAny: 0,
    vu: { value: v }, nAtV: 0, tu: { value: 0 }, combos: [], ...o,
  } as BeamDemand;
}
const line = (r: ReturnType<typeof beamRow>, label: string) => r.verifications.find((v) => v.label === label);

describe('a beam that counts on its compression bars', () => {
  for (const code of ['cirsoc201-2025', 'aci318-19', 'nsr10-c-2010', 'ds60-2011', 'e060-2009', 'is456-2000'] as SheetCode[]) describe(code, () => {
    const rules = rulesFor(code);

    it('proposes stirrups that hold them', () => {
      const r = rules.beamRow(beam(150, 0), ctx(), undefined, fmt);
      expect(line(r, 'rcSheets.v.heldSpacing')).toMatchObject({ ok: true });
      expect(line(r, 'rcSheets.v.heldDia')).toMatchObject({ ok: true });
      const thinnest = Math.min(...r.adopted.top.filter((g) => g.count > 0).map((g) => g.dia));
      expect(r.adopted.stirrups.spacing).toBeLessThanOrEqual(Math.min(0.016 * thinnest, 0.2) + 1e-9);
      expect(r.req.sMax).toBeLessThanOrEqual(Math.min(0.016 * thinnest, 0.2) + 1e-9);
    });

    it('fails with them farther apart, and says nothing where the concrete is enough', () => {
      const r = rules.beamRow(beam(150, 0), ctx(), undefined, fmt);
      const wide = rules.beamRow(beam(150, 0), ctx(), { ...r.adopted, stirrups: { ...r.adopted.stirrups, spacing: 0.25 } }, fmt);
      expect(wide.status).toBe('fail');
      expect(line(wide, 'rcSheets.v.heldSpacing')).toMatchObject({ ok: false });
      expect(line(rules.beamRow(beam(40, 0), ctx(), undefined, fmt), 'rcSheets.v.heldSpacing')).toBeUndefined();
    });

    it('says so once, and leaves the shear limit its own value and its own clause', () => {
      const deep = beam(420, 0, { h: 0.6, vu: { value: 60 } }), r = rules.beamRow(deep, ctx(), undefined, fmt);
      const held = parseFloat(line(r, 'rcSheets.v.heldSpacing')!.capacity!.slice(2)) / 100, shear = parseFloat(line(r, 'rcSheets.v.stirrupSpacing')!.capacity!.slice(2)) / 100;
      expect(shear).toBeGreaterThan(held + 0.01);
      const between = rules.beamRow(deep, ctx(), { ...r.adopted, stirrups: { ...r.adopted.stirrups, spacing: (held + shear) / 2 } }, fmt);
      expect(between.verifications.filter((v) => !v.ok && /[sS]pacing$/.test(v.label)).map((v) => v.label)).toEqual(['rcSheets.v.heldSpacing']);
      expect(between.status).toBe('fail');
      const steps = JSON.stringify(between.steps);
      expect(steps).toContain(`${fmt(shear * 100, 1)} cm`);
      expect(between.req.sMax).toBeCloseTo(held, 3);
    });
  });
});

describe('chapter 18', () => {
  it('a face with no bars asks for the least steel, in numbers', () => {
    const bars = [{ count: 3, dia: 16 }], none = [{ top: bars, bottom: [] }, { top: [], bottom: bars }, { top: [], bottom: [] }];
    for (const s of none) for (const e of none) {
      const r = faceRule({ b: 0.25, h: 0.5 }, { mat: { fc: 25, fy: 420 }, cover: 0.03 }, 8, s, s, e);
      expect(r.least.need).toBeGreaterThan(3);
      expect(Number.isFinite(r.more.top) && Number.isFinite(r.more.bottom)).toBe(true);
      expect(r.quarterOk).toBe(false);
    }
  });

  const seismic = { overstrength: 1.25 };
  const inner = { faces: { start: 0.2, end: 0.2, shearAt: 0.4 }, ends: { start: column(0.2), end: column(0.2) }, line: { group: 1, index: 1, spans: 3, startNode: 1, endNode: 2, lineName: 'V1' }, gravityShear: 20, b: 0.25, h: 0.5 };

  it('proposes the least steel in both faces and no bar thicker than the column over 20', () => {
    const r = beamRow(beam(60, 90, inner), ctx({ seismic }), undefined, fmt);
    expect(line(r, 'rcSheets.e060.v.continuous')).toMatchObject({ ok: true, clause: '§18.6.3.1' });
    expect(line(r, 'rcSheets.v.seisJointDepth')).toMatchObject({ ok: true, clause: '§18.8.2.3' });
    expect(Math.max(...[...r.adopted.top, ...r.adopted.bottom].map((g) => g.dia))).toBeLessThanOrEqual(20);
  });

  it('a column off its node lets through the bars of the same column on it, whichever way it stands', () => {
    const at = (half: number, outer?: number) => {
      const held: BeamEnd = { kind: 'column', half, ...(outer === undefined ? {} : { outer }) };
      return beam(60, 90, { ...inner, ends: { start: held, end: held } });
    };
    expect(jointBars([10, 12, 16, 20, 25], [at(0.2)], 420)).toEqual([10, 12, 16, 20]);
    for (const [half, outer] of [[0.3, 0.1], [0.1, 0.3], [0, 0.4], [0.4, 0]] as const) {
      expect(jointBars([10, 12, 16, 20, 25], [at(half, outer)], 420), `${half} + ${outer}`).toEqual([10, 12, 16, 20]);
      const depth = jointDepth(at(half, outer), 20, 420)!, centred = jointDepth(at(0.2), 20, 420)!;
      expect(depth.has).toBeCloseTo(centred.has, 9);
      expect(depth.need).toBeCloseTo(centred.need, 9);
    }
  });

  it('a wall the beam crosses is no beam-column joint: its bars are free and its thickness is not checked as one', () => {
    const wall: BeamEnd = { kind: 'column', half: 0.1, wall: true }, across = beam(60, 90, { ...inner, ends: { start: wall, end: wall } });
    expect(jointBars([10, 12, 16, 20, 25], [across], 420)).toEqual([10, 12, 16, 20, 25]);
    expect(jointDepth(across, 25, 420)).toBeNull();
    expect(jointDepth(beam(60, 90, { ...inner, ends: { start: wall, end: column(0.2) } }), 25, 420)!.has).toBeCloseTo(0.4, 9);
    expect(line(beamRow(across, ctx({ seismic }), undefined, fmt), 'rcSheets.v.seisJointDepth')).toBeUndefined();
  });

  it('asks for the steel a face lacks: 1.4·b·d/fy with 25 MPa concrete', () => {
    const d = beam(60, 90, inner), bars = { top: [{ count: 2, dia: 10 }], bottom: [{ count: 4, dia: 16 }] };
    const r = faceRule(d, ctx(), 8, bars, bars, bars);
    const depth = 0.5 - 0.03 - 0.008 - 0.005, need = (1.4 / 420) * 0.25 * depth * 1e4;
    expect(r.least).toMatchObject({ face: 'top', has: expect.closeTo(1.571, 2), need: expect.closeTo(need, 3) });
    expect(r.more.top).toBeGreaterThanOrEqual(need - 1.571 - 1e-3);
  });

  it('2.5 % of Grade 420 bars and 2 % of stronger ones; a Ø25 through a 40 cm column does not verify', () => {
    const own = { bottom: [{ count: 3, dia: 25 }], top: [{ count: 3, dia: 25 }], stirrups: { legs: 2, dia: 10, spacing: 0.1 } };
    const at = (fy: number) => beamRow(beam(60, 90, inner), ctx({ seismic, mat: { fc: 25, fy } }), own, fmt);
    expect(line(at(420), 'rcSheets.v.seisBeamRho')!.capacity).toBe('≤ 2.5 %');
    expect(line(at(500), 'rcSheets.v.seisBeamRho')!.capacity).toBe('≤ 2.0 %');
    expect(line(at(420), 'rcSheets.v.seisJointDepth')).toMatchObject({ ok: false, demand: '20·db = 50 cm', capacity: '40 cm' });
    expect(line(at(500), 'rcSheets.v.seisJointDepth')).toMatchObject({ ok: false, demand: '26·db = 65 cm' });
  });
});
