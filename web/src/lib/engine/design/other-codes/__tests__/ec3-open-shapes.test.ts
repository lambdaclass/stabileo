/**
 * EN 1993-1-1 on a channel, a tee and an angle: the class, the moduli of their outline, flexural
 * buckling about the right axes and 6.3.1.4 from the flexural-torsional cubic, against closed forms.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../../../store/model.svelte';
import { uiStore } from '../../../../store/ui.svelte';
import '../../../../store/index';
import { initSolver } from '../../../wasm-solver';
import { memberContexts, runOtherCode } from '../run';
import { AISC360, EC3, EC3_SHEET, ec3Chi } from '../steel-codes';
import { ec3OpenProps, ncrFlexuralTorsional } from '../ec3-open-shapes';
import { profileByName, profileToSectionFull } from '../../../../data/steel-profiles';

const E = 200_000, FY = 235, L = 2.5;
const section = (name: string) => { const p = profileByName(name)!; return { name: p.name, profileFamily: p.family, ...profileToSectionFull(p) }; };

/** A pinned strut of `name`, torsion held at both ends, under `P` kN and, when asked, a transverse load. */
function strut(name: string, P: number, q = 0) {
  modelStore.clear();
  const mat = modelStore.addMaterial({ name: 'S', e: E, nu: 0.3, rho: 0, fy: FY, fu: 360 } as never);
  const sec = modelStore.addSection(section(name) as never);
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, L);
  const el = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(el, mat);
  modelStore.updateElementSection(el, sec);
  modelStore.addSupport(a, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: false, ry: false, rz: true } });
  modelStore.addSupport(b, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: false, rx: false, ry: false, rz: true } });
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  for (const c of [...modelStore.model.loadCases]) modelStore.removeLoadCase(c.id);
  const dead = modelStore.addLoadCase('D', 'D');
  modelStore.addNodalLoad3D(b, 0, 0, -P, 0, 0, 0, dead);
  if (q) modelStore.addDistributedLoad3D(el, q, q, q, q, undefined, undefined, dead);
  modelStore.addCombination('1.0D', [{ caseId: dead, factor: 1 }]);
  const r = modelStore.solveCombinations3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  return memberContexts(modelStore.model as never, r.perCombo, modelStore.combinations);
}

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; });
afterEach(() => { uiStore.analysisMode = '3d'; });

describe('the least root of the flexural-torsional cubic', () => {
  it('is the least of the three forces when the shear centre is on the centroid', () => {
    expect(ncrFlexuralTorsional(500, 300, 400, 0, 0, 1e-3)).toBeCloseTo(300, 6);
  });

  it('is the closed form of a monosymmetric section, coupling torsion with flexure about the axis of symmetry', () => {
    const [n1, n2, nT, o1, i0sq] = [800, 5000, 600, 0.02, 0.0012];
    const beta = 1 - (o1 * o1) / i0sq;
    const closed = ((n1 + nT) - Math.sqrt((n1 + nT) ** 2 - 4 * beta * n1 * nT)) / (2 * beta);
    expect(ncrFlexuralTorsional(n1, n2, nT, o1, 0, i0sq)).toBeCloseTo(closed, 6);
  });
});

describe('EN 1993-1-1 on channels, tees and angles', () => {
  it('reads each one as its own section, and leaves AISC 360 refusing them', () => {
    for (const name of ['UPN 100', 'T 25x25x3.2', 'L 60x60x6']) {
      const ctx = strut(name, 10);
      const row = runOtherCode(EC3, ctx).rows[0]!;
      expect(row.status, name).toBe('checked');
      expect(runOtherCode(AISC360, strut(name, 10)).rows[0]!.status, name).toBe('skipped');
    }
  });

  it('a channel strut: 6.3.1.4 from the cubic with its shear centre off the web, curve c', () => {
    const P = 60;
    const ctx = strut('UPN 100', P);
    const p = ec3OpenProps(ctx[0]!.section, FY, true);
    if (!p || 'skip' in p) throw new Error('props');
    expect(p.cls).toBeLessThanOrEqual(3);
    expect(p.curves).toEqual({ y: 'c', z: 'c', lt: 'd' });
    const Epa = E * 1e6, G = Epa / 2.6, fy = FY * 1e6;
    const i0sq = (p.torsion.i1 + p.torsion.i2) / p.A + p.torsion.o1 ** 2;
    const nT = (G * p.J + Math.PI ** 2 * Epa * p.Cw / (L * L)) / i0sq;
    const n1 = Math.PI ** 2 * Epa * p.Iy / (L * L), n2 = Math.PI ** 2 * Epa * p.Iz / (L * L);
    const ncr = ncrFlexuralTorsional(n1, n2, nT, p.torsion.o1, 0, i0sq);
    expect(ncr).toBeLessThan(Math.min(n1, nT));
    const nb = ec3Chi(Math.sqrt(p.A * fy / ncr), 'c') * p.A * fy / 1e3;
    const row = runOtherCode(EC3, ctx).rows[0]!;
    if (row.status !== 'checked') throw new Error('not checked');
    const tf = row.reading.parts!.find((x) => x.clause === '6.3.1.4')!;
    expect(tf.ratio).toBeCloseTo(P / nb, 6);
  });

  it('an angle strut buckles about its minor principal axis, and its 6.3.1.4 reads the shear centre at the heel', () => {
    const ctx = strut('L 60x60x6', 40);
    const p = ec3OpenProps(ctx[0]!.section, FY, true);
    if (!p || 'skip' in p) throw new Error('props');
    const geometric = Math.min(ctx[0]!.section.iy!, ctx[0]!.section.iz);
    expect(p.Iz).toBeLessThan(0.7 * geometric);
    expect(p.Iy).toBeGreaterThan(geometric);
    expect(p.torsion.o2).toBeCloseTo(0, 9);
    const t = 0.006, b = 0.06, c = (b * t * b / 2 + (b - t) * t * t / 2) / (b * t + (b - t) * t);
    expect(Math.abs(p.torsion.o1)).toBeCloseTo(Math.SQRT2 * (c - t / 2), 9);
    const row = runOtherCode(EC3, ctx).rows[0]!;
    if (row.status !== 'checked') throw new Error('not checked');
    expect(row.reading.parts!.some((x) => x.clause === '6.3.1.4')).toBe(true);
  });

  it('an unequal-leg angle takes the elastic modulus of unsymmetric bending, never above the geometric one', () => {
    const sec = section('L 150x100x10');
    const p = ec3OpenProps(sec as never, FY, false);
    if (!p || 'skip' in p) throw new Error('props');
    const H = 0.15, t = 0.01, B = 0.1;
    const cy = (H * t * H / 2 + (B - t) * t * t / 2) / (H * t + (B - t) * t);
    expect(p.Wely).toBeLessThan(sec.iy! / (H - cy));
  });

  it('an unequal-leg angle drawn with its long leg along b swaps its two moduli', () => {
    const up = section('L 150x100x10');
    const lying = { ...up, h: up.b, b: up.h, iy: up.iz, iz: up.iy };
    const a = ec3OpenProps(up as never, FY, false), b = ec3OpenProps(lying as never, FY, false);
    if (!a || 'skip' in a || !b || 'skip' in b) throw new Error('props');
    expect(b.Wely).toBeCloseTo(a.Welz, 12);
    expect(b.Welz).toBeCloseTo(a.Wely, 12);
  });

  it('a class 4 angle is left out, with the reason', () => {
    const thin = { ...section('L 150x100x10'), t: 0.006, tw: 0.006, tf: 0.006 };
    expect(ec3OpenProps(thin as never, 355, true)).toEqual({ skip: 'otherCodes.skip.ec3Class4' });
  });

  it('a tee or an angle bent over an unbraced length is not checked in lateral-torsional buckling; one without bending is', () => {
    for (const name of ['T 25x25x3.2', 'L 60x60x6']) {
      const bent = runOtherCode(EC3_SHEET, strut(name, 2, 0.5)).rows[0]!;
      if (bent.status !== 'checked') throw new Error(`${name} not checked`);
      expect(bent.reading.unevaluated, name).toContain('otherCodes.check.ec3LtbOpen');
      expect(bent.reading.unevaluated.join(' '), name).not.toMatch(/6\.2\.9/);
      const axial = runOtherCode(EC3_SHEET, strut(name, 2)).rows[0]!;
      if (axial.status !== 'checked') throw new Error(`${name} not checked`);
      expect(axial.reading.unevaluated, name).not.toContain('otherCodes.check.ec3LtbOpen');
    }
  });
});
