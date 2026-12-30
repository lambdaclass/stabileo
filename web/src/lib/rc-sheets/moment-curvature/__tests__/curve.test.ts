import { beforeAll, describe, expect, it } from 'vitest';
import { initSolver, sectionMomentCurvature } from '../../../engine/wasm-solver';
import { beamSection, columnSection } from '../../drawing';
import { makeFmt } from '../../format';
import type { ColumnAdopted } from '../../types';
import { curveInput, DEFAULT_ASSUMPTIONS, readAssumptions, type CurveAssumptions, type SectionToBend } from '../input';
import { curveTable, eventsOf, pointAt, readingOf } from '../view';

beforeAll(async () => { await initSolver(); });

const UP = Math.PI / 2;
const A = DEFAULT_ASSUMPTIONS;
const bend = (s: SectionToBend, n = 0, direction = UP, a: CurveAssumptions = A) => sectionMomentCurvature(curveInput(s, a, n, direction).input);
const square = (o: Partial<ColumnAdopted> = {}): SectionToBend => ({ drawing: columnSection(0.4, 0.6, 0.04, { corner: 20, nx: 1, dx: 20, ny: 2, dy: 20, tieDia: 10, tieSpacing: 0.1, ...o }), spacing: o.tieSpacing ?? 0.1, mat: { fc: 30, fy: 420 } });
const round = (spiral?: true): SectionToBend => ({ drawing: columnSection(0.5, 0.5, 0.04, { ring: 8, corner: 20, nx: 0, dx: 0, ny: 0, dy: 0, tieDia: 10, tieSpacing: 0.08, ...(spiral ? { spiral } : {}) }), spacing: 0.08, mat: { fc: 30, fy: 420 } });

describe('the moment–curvature of an adopted section', () => {
  it('bends a beam to its nominal moment, in the order cracks, yield, nominal, end', () => {
    const d = beamSection(0.3, 0.6, 0.03, [{ count: 2, dia: 12 }], [{ count: 4, dia: 20 }], { dia: 8, spacing: 0.15, legs: 2 });
    const c = bend({ drawing: d, spacing: 0.15, mat: { fc: 30, fy: 420 } });
    const as = 4 * Math.PI * 0.01 ** 2, depth = 0.6 - 0.03 - 0.008 - 0.01, a = (as * 420) / (0.85 * 30 * 0.3);
    expect(c.status).toBe('complete');
    expect(c.nominal!.moment / (as * 420e3 * (depth - a / 2))).toBeCloseTo(1, 1);
    expect(eventsOf(c).map((e) => e.event).filter((e) => e !== 'spalling' && e !== 'peak')).toEqual(['cracking', 'firstYield', 'nominal', 'ultimate']);
    const r = readingOf(c);
    expect(r.ductility!).toBeGreaterThan(5);
    expect(r.stiffnessShare!).toBeGreaterThan(0.2);
    expect(r.stiffnessShare!).toBeLessThan(0.6);
  });

  it('carries more sagging than hogging where the steel is below, and the flange helps it', () => {
    const groups = [[{ count: 2, dia: 12 }], [{ count: 6, dia: 20 }], { dia: 8, spacing: 0.15, legs: 2 }] as const;
    const web = beamSection(0.3, 0.6, 0.03, ...groups);
    const tee = { ...web, flange: { left: 0.4, right: 0.4, hf: 0.12, bf: 1.1 } }, mat = { fc: 25, fy: 420 };
    const at = (drawing: typeof web, dir: number) => bend({ drawing, spacing: 0.15, mat }, 0, dir);
    expect(at(web, UP).nominal!.moment).toBeGreaterThan(at(web, -UP).nominal!.moment * 2);
    expect(at(tee, UP).nominal!.moment).toBeGreaterThan(at(web, UP).nominal!.moment);
    expect(at(tee, UP).nominal!.neutralAxis!).toBeLessThan(at(web, UP).nominal!.neutralAxis!);
    expect(Math.abs(at({ ...tee, flange: { left: 0.8, right: 0, hf: 0.12, bf: 1.1 } }, UP).nominal!.transverse)).toBeGreaterThan(1);
  });

  it('is stronger about its long side, and more ductile with closer hoops and less axial force', () => {
    expect(bend(square(), 800, UP).peak!.moment).toBeGreaterThan(bend(square(), 800, 0).peak!.moment);
    const ductility = (s: SectionToBend, n: number) => readingOf(bend(s, n)).ductility!;
    expect(ductility(square({ tieSpacing: 0.08 }), 1500)).toBeGreaterThan(ductility(square({ tieSpacing: 0.25 }), 1500));
    expect(ductility(square(), 600)).toBeGreaterThan(ductility(square(), 2400));
  });

  it('confines a round column more with a spiral than with hoops, and not at all when told not to', () => {
    const spiral = curveInput(round(true), A, 1000, UP), hoops = curveInput(round(), A, 1000, UP), plain = curveInput(round(), { ...A, confined: false }, 1000, UP);
    expect(spiral.confinement!.fcc).toBeGreaterThan(hoops.confinement!.fcc);
    expect(plain.confinement).toBeNull();
    expect(plain.input.core).toBeUndefined();
    const end = (x: typeof plain) => sectionMomentCurvature(x.input).ultimate!;
    expect(end(plain).cause).toBe('concreteCrushing');
    expect(end(plain).point.curvature).toBeLessThan(end(hoops).point.curvature / 2);
  });

  it('says when the axial force is more than the section carries', () => {
    expect(bend(square(), 20000).status).toBe('axialTooLarge');
    expect(bend(square(), -20000).status).toBe('axialTooLarge');
    expect(readingOf(bend(square(), 20000))).toEqual({ ductility: null, moment: null, stiffnessShare: null });
  });

  it('takes the strengths with their factors, each inside its range', () => {
    const more = bend(square(), 500, UP, { ...A, fyFactor: 1.2 });
    expect(more.peak!.moment).toBeGreaterThan(bend(square(), 500).peak!.moment * 1.05);
    expect(readAssumptions({ fcFactor: 9, epsSu: 0, hardening: NaN })).toEqual({ ...A, fcFactor: 2, epsSu: 0.02 });
    expect(sectionMomentCurvature(curveInput({ ...square(), mat: { fc: 90, fy: 500 } }, A, 500, UP).input).status).toBe('complete');
    expect(sectionMomentCurvature(curveInput({ ...square(), mat: { fc: 20, fy: 700 } }, { ...A, epsSu: 0.02, epsSh: 0.003, fyFactor: 1.5 }, 0, UP).input).status).toBe('complete');
  });

  it('reads the curve between its points and writes it for a spreadsheet', () => {
    const c = bend(round(), 800), [p, q] = [c.points[40]!, c.points[41]!];
    const mid = pointAt(c.points, (p.curvature + q.curvature) / 2)!;
    expect(mid.moment).toBeCloseTo((p.moment + q.moment) / 2, 9);
    expect(pointAt(c.points, 99)).toBe(c.points.at(-1));
    expect(pointAt([], 0)).toBeNull();
    const rows = curveTable(c, ['a', 'b', 'c', 'd', 'e'], makeFmt(',')).split('\n');
    expect(rows).toHaveLength(c.points.length + 1);
    expect(rows.every((r) => r.split('\t').length === 5)).toBe(true);
    expect(rows[42]!.split('\t')[1]).toBe(q.moment.toFixed(2).replace('.', ','));
  });
});
