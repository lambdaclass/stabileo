/**
 * AISC 360 and EN 1993-1-1 through the engine's checkers, on a pinned IPE 300 column, against
 * the codes' own closed forms: E3 and 6.3.1.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../../../store/model.svelte';
import { uiStore } from '../../../../store/ui.svelte';
import '../../../../store/index';
import { initSolver } from '../../../wasm-solver';
import { memberContexts, runOtherCode } from '../run';
import { AISC360, EC3, aiscGaps } from '../steel-codes';
import { ec3Class, ec3Curves } from '../ec3-classify';
import { steelProps } from '../steel-props';
import { steelSectionConstants } from '../../../steel/section-constants';
import type { OtherCode } from '../types';

const IPE300 = { name: 'IPE 300', profileFamily: 'IPE', a: 53.8e-4, iy: 8356e-8, iz: 603.8e-8, h: 0.3, b: 0.15, tw: 0.0071, tf: 0.0107, j: 20.1e-8, shape: 'I' as const };
const E = 200_000, FY = 235, L = 4, P = 300;

function column(section: object = IPE300, fy = FY, pull = false, tensionConnection?: object) {
  modelStore.clear();
  const mat = modelStore.addMaterial({ name: 'S', e: E, nu: 0.3, rho: 78.5, fy, fu: 1.5 * fy } as never);
  const sec = modelStore.addSection(section as never);
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, L);
  const el = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(el, mat);
  modelStore.updateElementSection(el, sec);
  // Pinned at both ends, torsion held at the base.
  modelStore.addSupport(a, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: false, ry: false, rz: true } });
  modelStore.addSupport(b, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: false, rx: false, ry: false, rz: false } });
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  for (const c of [...modelStore.model.loadCases]) modelStore.removeLoadCase(c.id);
  const dead = modelStore.addLoadCase('D', 'D');
  modelStore.addNodalLoad3D(b, 0, 0, pull ? P : -P, 0, 0, 0, dead);
  if (tensionConnection) modelStore.updateElement(el, { tensionConnection } as never);
  modelStore.addCombination('1.0D', [{ caseId: dead, factor: 1 }]);
  const r = modelStore.solveCombinations3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  return memberContexts(modelStore.model as never, r.perCombo, modelStore.combinations);
}

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; });
afterEach(() => { uiStore.analysisMode = '3d'; });

function beam(Lb: number, q: number) {
  modelStore.clear();
  const mat = modelStore.addMaterial({ name: 'S235', e: E, nu: 0.3, rho: 78.5, fy: FY, fu: 360 } as never);
  const sec = modelStore.addSection(IPE300 as never);
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(Lb, 0, 0);
  const el = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(el, mat);
  modelStore.updateElementSection(el, sec);
  modelStore.addSupport(a, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } });
  modelStore.addSupport(b, 'custom3d', undefined, { dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false } });
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  for (const c of [...modelStore.model.loadCases]) modelStore.removeLoadCase(c.id);
  const dead = modelStore.addLoadCase('D', 'D');
  modelStore.addDistributedLoad3D(el, 0, 0, -q, -q, undefined, undefined, dead);
  modelStore.addCombination('1.0D', [{ caseId: dead, factor: 1 }]);
  const r = modelStore.solveCombinations3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  return memberContexts(modelStore.model as never, r.perCombo, modelStore.combinations);
}

describe('steel members under other codes', () => {
  it('AISC 360: a pinned column reads P/φPn with Fcr from E3, about the weak axis', () => {
    const run = runOtherCode(AISC360, column());
    expect(run.errorKey).toBeUndefined();
    const row = run.rows[0]!;
    expect(row.status).toBe('checked');
    const rz = Math.sqrt(IPE300.iz / IPE300.a);
    const Fe = (Math.PI ** 2 * E) / (L / rz) ** 2;
    const Fcr = FY / Fe <= 2.25 ? 0.658 ** (FY / Fe) * FY : 0.877 * Fe;
    const phiPn = 0.9 * Fcr * 1e3 * IPE300.a; // kN
    if (row.status === 'checked') expect(row.reading.ratio / (P / phiPn)).toBeCloseTo(1, 3);
  });

  it('EN 1993-1-1: the same column reads NEd/Nb,Rd with χ from curve b', () => {
    const p = steelProps(IPE300 as never);
    if ('skip' in p) throw new Error('props');
    expect(ec3Curves(p, true)).toEqual({ y: 'a', z: 'b' });
    // The same plates not picked from a rolled catalogue are taken as welded, Table 6.2.
    expect(ec3Curves(p, false)).toEqual({ y: 'b', z: 'c' });
    const run = runOtherCode(EC3, column());
    const row = run.rows[0]!;
    expect(row.status).toBe('checked');
    const iz = Math.sqrt(IPE300.iz / IPE300.a);
    // λ₁ = π√(E/fy): the 93,9ε of the code is this at E = 210 GPa, and the material here is 200 GPa.
    const lam = L / iz / (Math.PI * Math.sqrt(E / FY));
    const phi = 0.5 * (1 + 0.34 * (lam - 0.2) + lam * lam);
    const chi = 1 / (phi + Math.sqrt(phi * phi - lam * lam));
    const NbRd = chi * IPE300.a * FY * 1e3; // kN, γM1 = 1,0
    if (row.status === 'checked') expect(row.reading.ratio / (P / NbRd)).toBeCloseTo(1, 3);
  });

  it('AISC 360: an unbraced beam reads Mu/φMn with F2-4 lateral-torsional buckling, Cb = 1 with the load on the top flange (Cb/1,4)', () => {
    const L = 8, q = 10;
    const row = runOtherCode(AISC360, beam(L, q)).rows[0]!;
    expect(row.status).toBe('checked');
    const p = steelProps(IPE300 as never);
    if ('skip' in p) throw new Error('props');
    const Es = E * 1e6, Fy = FY * 1e6;
    const ho = IPE300.h - IPE300.tf, Cw = (IPE300.iz * ho * ho) / 4;
    const rts = Math.sqrt(Math.sqrt(IPE300.iz * Cw) / p.Sy);
    const J = steelSectionConstants(IPE300 as never).J;
    const jc = J / (p.Sy * ho);
    const Lp = 1.76 * p.rz * Math.sqrt(Es / Fy);
    const Lr = 1.95 * rts * (Es / (0.7 * Fy)) * Math.sqrt(jc + Math.sqrt(jc * jc + 6.76 * (0.7 * Fy / Es) ** 2));
    expect(L).toBeGreaterThan(Lr);
    // The app does not know where the load acts: top flange, Cb·1,4^(2y/h) = 1/1,4 (Helwig et al. 1997).
    const Cb = 1 / 1.4;
    const Fcr = (Cb * Math.PI ** 2 * Es) / (L / rts) ** 2 * Math.sqrt(1 + 0.078 * jc * (L / rts) ** 2);
    const phiMn = 0.9 * Math.min(Fcr * p.Sy, Fy * p.Zy) / 1e3; // kN·m
    expect(Lp).toBeLessThan(L);
    if (row.status === 'checked') {
      expect(row.reading.ratio / (((q * L * L) / 8) / phiMn)).toBeCloseTo(1, 3);
      expect(row.reading.unevaluated).toEqual([]);
    }
  });

  it('EN 1993-1-1: the same beam reads MEd/Mb,Rd with Mcr for C1 = C2 = 1, load on the top flange, χLT from curve a', () => {
    const L = 8, q = 10;
    const row = runOtherCode(EC3, beam(L, q)).rows[0]!;
    expect(row.status).toBe('checked');
    const p = steelProps(IPE300 as never);
    if ('skip' in p) throw new Error('props');
    const Es = E * 1e6, G = Es / 2.6, Fy = FY * 1e6;
    const Iw = (IPE300.iz * (IPE300.h - IPE300.tf) ** 2) / 4, It = steelSectionConstants(IPE300 as never).J;
    // NCCI SN003b eq. (2): the app does not know where the load acts, so zg = h/2 (top flange).
    const c2zg = IPE300.h / 2;
    const Mcr = ((Math.PI ** 2 * Es * IPE300.iz) / L ** 2)
      * (Math.sqrt(Iw / IPE300.iz + (L * L * G * It) / (Math.PI ** 2 * Es * IPE300.iz) + c2zg ** 2) - c2zg);
    const lam = Math.sqrt((p.Zy * Fy) / Mcr);
    const phi = 0.5 * (1 + 0.21 * (lam - 0.2) + lam * lam);
    const chi = Math.min(1, 1 / (phi + Math.sqrt(phi * phi - lam * lam)));
    const MbRd = (chi * p.Zy * Fy) / 1e3;
    if (row.status === 'checked') expect(row.reading.ratio / (((q * L * L) / 8) / MbRd)).toBeCloseTo(1, 3);
  });

  it('EN 1993-1-1: a Class 4 welded I column reads NEd/(χ·Aeff·fy), Aeff by EN 1993-1-5 4.4', () => {
    // 600×300×12×6, S355: flange c/t = 12,25 > 14ε, web c/t = 96 > 42ε.
    const h = 0.6, b = 0.3, tf = 0.012, tw = 0.006, fy = 355;
    const a = 2 * b * tf + (h - 2 * tf) * tw;
    const iy = (b * h ** 3 - (b - tw) * (h - 2 * tf) ** 3) / 12;
    const iz = (2 * tf * b ** 3) / 12 + ((h - 2 * tf) * tw ** 3) / 12;
    const sec = { name: 'welded 600', shape: 'I', a, iy, iz, h, b, tw, tf, j: (2 * b * tf ** 3 + (h - 2 * tf) * tw ** 3) / 3 };
    const p = steelProps(sec as never);
    if ('skip' in p) throw new Error('props');
    expect(ec3Class(p, fy, true)).toBe(4);
    const row = runOtherCode(EC3, column(sec, fy)).rows[0]!;
    expect(row.status).toBe('checked');
    // ρ from λp = √(fy/σcr), σcr = kσ·π²E/(12(1−ν²))·(t/c)², E = 200 GPa as the material states.
    const lp = (c: number, t: number, k: number) => Math.sqrt(fy / ((k * Math.PI ** 2 * E) / (12 * 0.91) * (t / c) ** 2));
    const lf = lp((b - tw) / 2, tf, 0.43), lw = lp(h - 2 * tf, tw, 4);
    const rf = lf > 0.748 ? (lf - 0.188) / lf ** 2 : 1, rw = lw > 0.673 ? (lw - 0.22) / lw ** 2 : 1;
    const aEff = a - 4 * (1 - rf) * ((b - tw) / 2) * tf - (1 - rw) * (h - 2 * tf) * tw;
    expect(aEff / a).toBeLessThan(0.8);
    const lam = Math.sqrt((aEff * fy) / ((Math.PI ** 2 * E * iz) / L ** 2));
    const phi = 0.5 * (1 + 0.49 * (lam - 0.2) + lam * lam); // welded I, tf ≤ 40, z-z: curve c
    const chi = 1 / (phi + Math.sqrt(phi * phi - lam * lam));
    if (row.status === 'checked') expect(row.reading.ratio / (P / (chi * aEff * fy * 1e3))).toBeCloseTo(1, 3);
  });

  it('AISC 360: a welded I column with a slender web is reduced by E7, not checked as E3 alone', () => {
    const h = 0.6, b = 0.3, tf = 0.012, tw = 0.006, fy = 355;
    const a = 2 * b * tf + (h - 2 * tf) * tw;
    const iy = (b * h ** 3 - (b - tw) * (h - 2 * tf) ** 3) / 12;
    const iz = (2 * tf * b ** 3) / 12 + ((h - 2 * tf) * tw ** 3) / 12;
    const sec = { name: 'welded 600', shape: 'I', a, iy, iz, h, b, tw, tf, j: (2 * b * tf ** 3 + (h - 2 * tf) * tw ** 3) / 3 };
    const row = runOtherCode(AISC360, column(sec, fy)).rows[0]!;
    expect(row.status).toBe('checked');
    const rz = Math.sqrt(iz / a), Fe = (Math.PI ** 2 * E) / (L / rz) ** 2;
    const Fcr = fy / Fe <= 2.25 ? 0.658 ** (fy / Fe) * fy : 0.877 * Fe;
    const e3Only = P / (0.9 * Fcr * 1e3 * a);
    if (row.status === 'checked') {
      expect(row.reading.unevaluated).toEqual([]);
      // h/tw = 96 against λr·√(Fy/Fcr) ≈ 36: the web loses a large part of its width.
      expect(row.reading.ratio).toBeGreaterThan(1.15 * e3Only);
    }
  });

  it('names what AISC 360 requires and the checker leaves out', () => {
    const p = steelProps({ ...IPE300, tf: 0.0055 } as never);
    if ('skip' in p) throw new Error('props');
    // b/2tf = 13,6 > 0,38·√(E/Fy) = 11,1: a noncompact flange, F3.
    expect(aiscGaps(p, FY, E).flexure).toBe(true);
    const ok = steelProps(IPE300 as never);
    if ('skip' in ok) throw new Error('props');
    expect(aiscGaps(ok, FY, E)).toEqual({ flexure: false, compression: false, shear: false });
  });

  it('classifies conservatively without the root radius, and refuses what it cannot read', () => {
    const p = steelProps(IPE300 as never);
    if ('skip' in p) throw new Error('props');
    expect(ec3Class(p, 235, false)).toBe(1);   // bending: flange 6,7 ≤ 9ε, web 39 ≤ 72ε
    expect(ec3Class(p, 235, true)).toBe(3);    // compression: web 39 > 38ε without the radius
    expect(steelProps({ ...IPE300, shape: 'L' } as never)).toEqual({ skip: 'otherCodes.skip.shapeNotCovered' });
    expect(steelProps({ ...IPE300, tw: undefined } as never)).toEqual({ skip: 'otherCodes.skip.noThickness' });
  });

  it('leaves a concrete member out, with the reason', () => {
    const ctxs = column();
    const mat = modelStore.addMaterial({ name: 'H-30', e: 30_000, nu: 0.2, rho: 25, fy: 30 } as never);
    const ctx = { ...ctxs[0]!, material: modelStore.materials.get(mat)! };
    const run = runOtherCode(AISC360, [ctx]);
    expect(run.rows[0]).toEqual({ elementId: ctx.elementId, status: 'skipped', reasonKey: 'otherCodes.skip.notSteel' });
  });
});

describe('shear across the web', () => {
  // RHS 200×100×6. AISC G4 with B4.1b(d): webs 2·(h − 3t)·t = 2·182·6 = 2184 mm², side walls 2·82·6 = 984 mm².
  // EN 1993-1-1 6.2.6(3)(f): A·h/(b + h) and A·b/(b + h), in the ratio h/b = 2.
  const RHS = { name: 'RHS 200x100x6', shape: 'RHS', a: 34.6e-4, iy: 1783e-8, iz: 601e-8, h: 0.2, b: 0.1, t: 0.006, j: 1519e-8 };
  const demand = (vy: number, vz: number) => ({ forces: { n: 0, my: 0, mz: 0, vy, vz } }) as never;

  it('sends a shear along b against the side walls, not the webs', () => {
    const ctx = { elementId: 1, section: RHS } as never;
    // Across: 300 kN on the side walls is the same utilisation as 300·182/82 kN on the webs (AISC), 300·2 (EN).
    expect((AISC360.forces!(ctx, demand(300, 0), {}) as { vStrong: number }).vStrong).toBeCloseTo(300e3 * 182 / 82, 3);
    expect((EC3.forces!(ctx, demand(300, 0), {}) as { vEd: number }).vEd).toBeCloseTo(600e3, 3);
    // Along the webs it is unchanged.
    expect((AISC360.forces!(ctx, demand(0, 300), {}) as { vStrong: number }).vStrong).toBeCloseTo(300e3, 3);
  });

  it('takes the webs\' flat depth h − 3t for the AISC shear area of a tube (G4, B4.1b(d))', () => {
    const p = steelProps(RHS as never) as { Aw: number; AwWeak: number };
    expect(p.Aw).toBeCloseTo(2 * (0.2 - 0.018) * 0.006, 12);
    expect(p.AwWeak).toBeCloseTo(2 * (0.1 - 0.018) * 0.006, 12);
  });

  it('gives an I its flanges for the shear across the web', () => {
    const p = steelProps(IPE300 as never);
    if ('skip' in p) throw new Error('skip');
    expect(p.AwWeak).toBeCloseTo(2 * 0.15 * 0.0107, 9);
  });
});

describe('a shear check with no shear area', () => {
  const without = (code: OtherCode, ...keys: string[]): OtherCode => ({
    ...code,
    member(ctx) {
      const m = code.member(ctx);
      if ('skip' in m) return m;
      const data = { ...m.data };
      for (const k of keys) delete data[k];
      return { ...m, data };
    },
  });
  const checked = (code: OtherCode) => {
    const row = runOtherCode(code, beam(4, 10)).rows[0]!;
    if (row.status !== 'checked') throw new Error(row.status);
    return row.reading;
  };

  it('AISC 360 without aw reads G2 as not evaluated, not as a pass', () => {
    const r = checked(without(AISC360, 'aw'));
    expect(r.unevaluated).toContain('Shear G2');
    expect(r.pass).toBe(false);
    expect(checked(AISC360).unevaluated).not.toContain('Shear G2');
  });

  it('EN 1993-1-1 without av or geometry reads 6.2.6 as not evaluated, not as a pass on 0,5·A', () => {
    const r = checked(without(EC3, 'av', 'geometry'));
    expect(r.unevaluated).toContain('Shear 6.2.6');
    expect(r.pass).toBe(false);
  });

  it('EN 1993-1-1 without av cannot clear 6.2.8, so moment and shear together are not evaluated', () => {
    const ctx = beam(4, 10)[0]!;
    const m = EC3.member(ctx);
    if ('skip' in m) throw new Error(m.skip);
    const d = { forces: { n: 0, my: 20, mz: 0, vy: 0, vz: 5 } } as never;
    const flags = (data: Record<string, unknown>) => (EC3.at!(ctx, d, data) as { unevaluated?: string[] }).unevaluated ?? [];
    expect(flags(m.data)).not.toContain('otherCodes.check.ec3ShearBending');
    const { av: _av, ...noAv } = m.data;
    expect(flags(noAv)).toContain('otherCodes.check.ec3ShearBending');
  });

  it('EN 1993-1-1 without av takes 6.2.6(3)(d) from the geometry the app sends (r = 0)', () => {
    const m = EC3.member(beam(4, 10)[0]!);
    if ('skip' in m) throw new Error(m.skip);
    const { av: _av, ...data } = m.data;
    const V = 100e3;
    const [r] = EC3.run({ members: [data], forces: [{ elementId: data.elementId, vEd: V }] }) as Array<Record<string, unknown>>;
    const vpl = ((IPE300.h - 2 * IPE300.tf) * IPE300.tw * FY * 1e6) / Math.sqrt(3);
    expect(r!.shearRatio as number).toBeCloseTo(V / vpl, 9);
    expect(r!.unevaluated).toEqual([]);
  });
});

describe('tension rupture on the net section (AISC D2(b), EN 1993-1-1 6.2.3(2)(b))', () => {
  const flanges = { kind: 'bolted', connected: 'flanges', diameterMm: 20, holeKind: 'standard', boltsPerLine: 3, lines: 2, pitchMm: 70 };
  for (const code of [AISC360, EC3] as OtherCode[]) {
    it(`${code.id}: a hanger with no end connection is not evaluated in tension`, () => {
      const row = runOtherCode(code, column(IPE300, FY, true)).rows[0]!;
      expect(row.status).toBe('checked');
      if (row.status !== 'checked') return;
      expect(row.reading.unevaluated.some((u) => /^Tension (D2\(b\)|6\.2\.3\(2\)\(b\))/.test(u))).toBe(true);
      expect(row.reading.pass).toBe(false);
    });
    it(`${code.id}: with its bolted ends described, rupture reads the net section`, () => {
      const row = runOtherCode(code, column(IPE300, FY, true, { i: flanges, j: flanges })).rows[0]!;
      expect(row.status).toBe('checked');
      if (row.status !== 'checked') return;
      expect(row.reading.unevaluated).toEqual([]);
      expect(row.reading.ratio).toBeGreaterThan(0);
    });
  }
});
