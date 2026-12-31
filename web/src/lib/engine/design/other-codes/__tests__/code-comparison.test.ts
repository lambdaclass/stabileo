/**
 * The worked cases of research/papers/building-codes/docs/COMPARISON.md, through every code Stabileo
 * implements for each, against the clauses by hand. A number in that page that moves fails here first.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../../../store/model.svelte';
import { uiStore } from '../../../../store/ui.svelte';
import '../../../../store/index';
import { initSolver } from '../../../wasm-solver';
import { memberContexts, runOtherCode } from '../run';
import { ACI318, EC2 } from '../concrete-codes';
import { AISC360, EC3 } from '../steel-codes';
import type { OtherCode } from '../types';
import { evaluateBeamSection } from '../../../codes/argentina/cirsoc201-beam-kernel';
import { checkSteelCompression, checkSteelTension, type SteelDesignParams } from '../../../codes/argentina/cirsoc301';
import { resolveTensionEnds } from '../../../verification-service';
import { loadCodeFor } from '../../../../codes/families';
import { statedInput } from '../../../../codes/families/stated-input';
import { velocityPressure as asceQz, KD_BUILDING } from '../../../../codes/asce7/wind';
import { velocityPressure as cirsocQz } from '../../../../codes/cirsoc102/wind';
import { responseCoefficient } from '../../../../codes/asce7/seismic';
import { saR, baseShear as tbdyBaseShear } from '../../../../codes/turkey/tbdy-spectrum';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; });
afterEach(() => { uiStore.analysisMode = '3d'; });

function resetLoads() {
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  for (const c of [...modelStore.model.loadCases]) modelStore.removeLoadCase(c.id);
  return modelStore.addLoadCase('D', 'D');
}
function contexts() {
  const r = modelStore.solveCombinations3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  return memberContexts(modelStore.model as never, r.perCombo, modelStore.combinations);
}
function ratioOf(code: OtherCode, ctxs: ReturnType<typeof contexts>) {
  const row = runOtherCode(code, ctxs).rows[0]!;
  if (row.status !== 'checked') throw new Error(`${code.id}: ${row.status}`);
  return row.reading;
}

const B = 0.3, H = 0.5, FC = 25, FY = 420, L = 6, Q = 30;
const AS = 4 * Math.PI * 0.016 ** 2 / 4;
const D = H - (0.025 + 0.008 + 0.008);

function rcBeam() {
  modelStore.clear();
  const mat = modelStore.addMaterial({ name: 'H-25', e: 25_000, nu: 0.2, rho: 0, fy: FC } as never);
  const sec = modelStore.addSection({ name: '30x50', shape: 'rect', b: B, h: H, a: B * H, iy: B * H ** 3 / 12, iz: H * B ** 3 / 12 } as never);
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(L, 0, 0);
  const el = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(el, mat);
  modelStore.updateElementSection(el, sec);
  modelStore.addSupport(a, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } });
  modelStore.addSupport(b, 'custom3d', undefined, { dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false } });
  const dead = resetLoads();
  modelStore.addDistributedLoad3D(el, 0, 0, -Q, -Q, undefined, undefined, dead);
  modelStore.addCombination('1.0D', [{ caseId: dead, factor: 1 }]);
  modelStore.reinforcementTransaction((tx) => tx.setReinforcement(el, { regions: { bottomSpan: { count: 4, diameter: 16 } }, stirrups: { diameter: 8, legs: 2, spacing: 0.15 } } as never));
  return contexts();
}

describe('C1 and C2 — a 30 × 50 RC beam, f\'c 25 MPa, 4 Ø16 of fy 420 MPa, d = 459 mm', () => {
  const mu = (Q * L * L) / 8;
  const section = (edition: '2025' | '2005', stirrups: boolean) => evaluateBeamSection({
    edition, fc: FC * 1e6, fy: FY * 1e6, b: B, h: H, d: D, As: AS,
    ...(stirrups ? { Av: 2 * Math.PI * 0.004 ** 2, s: 0.15, fyt: FY * 1e6 } : {}),
  })!;
  it('flexure: CIRSOC 201 in both editions equals ACI 318-19, and EN 1992-1-1 is 4 % lower', () => {
    const a = (AS * FY) / (0.85 * FC * B);
    const phiMn = 0.9 * AS * FY * 1e3 * (D - a / 2);
    const fcd = FC / 1.5, fyd = FY / 1.15, x = (AS * fyd) / (0.8 * fcd * B);
    const mrd = AS * fyd * 1e3 * (D - 0.4 * x);
    expect(phiMn).toBeCloseTo(131.5, 1);
    expect(mrd).toBeCloseTo(126.2, 1);
    expect(mu / ratioOf(ACI318, rcBeam()).ratio / phiMn).toBeCloseTo(1, 3);
    expect(mu / ratioOf(EC2, rcBeam()).ratio / mrd).toBeCloseTo(1, 3);
    for (const ed of ['2025', '2005'] as const) expect(section(ed, false).phiMn / 1e3 / phiMn).toBeCloseTo(1, 3);
  });
  it('shear: with Ø8 at 150 mm the editions agree; without stirrups 2025 gives 40 % less', () => {
    const sq = Math.sqrt(FC), bwd = B * D * 1e3;
    expect(section('2025', true).Vc / 1e3).toBeCloseTo(0.17 * sq * bwd, 6);
    expect(section('2005', true).Vc / 1e3).toBeCloseTo((sq / 6) * bwd, 6);
    const rho = AS / (B * D), lambdaS = Math.sqrt(2 / (1 + 0.004 * D * 1000));
    const vc25 = 0.66 * lambdaS * Math.cbrt(rho) * sq * bwd;
    expect(section('2025', false).Vc / 1e3).toBeCloseTo(vc25, 6);
    expect(vc25).toBeCloseTo(68.7, 1);
    expect(section('2005', false).Vc / 1e3).toBeCloseTo(114.75, 6);
    expect(section('2025', false).phiVn / section('2005', false).phiVn).toBeCloseTo(0.599, 3);
  });
});

const IPE300 = { name: 'IPE 300', profileFamily: 'IPE', a: 53.8e-4, iy: 8356e-8, iz: 603.8e-8, h: 0.3, b: 0.15, tw: 0.0071, tf: 0.0107, j: 20.1e-8, shape: 'I' as const };
const E = 200_000, FYS = 235, FUS = 360, LC = 4, P = 300;

function steelMember(pull: boolean, tensionConnection?: object) {
  modelStore.clear();
  const mat = modelStore.addMaterial({ name: 'S235', e: E, nu: 0.3, rho: 0, fy: FYS, fu: FUS } as never);
  const sec = modelStore.addSection(IPE300 as never);
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, LC);
  const el = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(el, mat);
  modelStore.updateElementSection(el, sec);
  modelStore.addSupport(a, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: false, ry: false, rz: true } });
  modelStore.addSupport(b, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: false, rx: false, ry: false, rz: false } });
  const dead = resetLoads();
  modelStore.addNodalLoad3D(b, 0, 0, pull ? P : -P, 0, 0, 0, dead);
  if (tensionConnection) modelStore.updateElement(el, { tensionConnection } as never);
  modelStore.addCombination('1.0D', [{ caseId: dead, factor: 1 }]);
  return contexts();
}
const cirsocIPE300 = (over: Partial<SteelDesignParams> = {}): SteelDesignParams => ({
  Fy: FYS, Fu: FUS, E, A: IPE300.a, Iz: IPE300.iy, Iy: IPE300.iz, h: IPE300.h, b: IPE300.b, tw: IPE300.tw, tf: IPE300.tf,
  L: LC, Lb: LC, J: IPE300.j, Cw: IPE300.iz * (IPE300.h - IPE300.tf) ** 2 / 4, shape: 'I', builtUp: false, ...over,
});
const flanges = { kind: 'bolted', connected: 'flanges', diameterMm: 20, holeKind: 'standard', boltsPerLine: 3, lines: 2, pitchMm: 70 };

describe('C3 and C5 — an IPE 300 in S235, 4 m, pinned, E = 200 GPa for every code', () => {
  const rz = Math.sqrt(IPE300.iz / IPE300.a), slender = LC / rz;
  it('compression: AISC 360 φ 0.90, CIRSOC 301 φ 0.85 on the same Fcr, EN 1993-1-1 curve b', () => {
    const fe = (Math.PI ** 2 * E) / slender ** 2;
    const fcr = 0.658 ** (FYS / fe) * FYS;
    const aisc = P / ratioOf(AISC360, steelMember(false)).ratio;
    expect(aisc / (0.9 * fcr * IPE300.a * 1e3)).toBeCloseTo(1, 3);
    expect(checkSteelCompression(cirsocIPE300(), P).phiPn / (0.85 * fcr * IPE300.a * 1e3)).toBeCloseTo(1, 3);
    const lam = slender / (Math.PI * Math.sqrt(E / FYS));
    const phi = 0.5 * (1 + 0.34 * (lam - 0.2) + lam * lam);
    const chi = 1 / (phi + Math.sqrt(phi * phi - lam * lam));
    expect(P / ratioOf(EC3, steelMember(false)).ratio / (chi * IPE300.a * FYS * 1e3)).toBeCloseTo(1, 3);
    expect([aisc, chi * IPE300.a * FYS * 1e3, 0.85 * fcr * IPE300.a * 1e3].map((v) => Math.round(v))).toEqual([559, 538, 528]);
  });
  it('tension, both flanges bolted with 2 × 3 M20: AISC and CIRSOC break at 0.75·Fu·Ae; EN reads 0.9·Anet·fu/γM2', () => {
    const ends = [{ elementId: 1, end: 'i' as const, connection: flanges as never }, { elementId: 1, end: 'j' as const, connection: flanges as never }];
    const conn = resolveTensionEnds(IPE300 as never, ends);
    const ae = conn.resolved!.Ae;
    const rupture = 0.75 * FUS * ae * 1e3;
    expect(rupture).toBeLessThan(0.9 * FYS * IPE300.a * 1e3);
    expect(P / ratioOf(AISC360, steelMember(true, { i: flanges, j: flanges })).ratio / rupture).toBeCloseTo(1, 3);
    expect(checkSteelTension(cirsocIPE300({ tensionConnection: conn }), P).phiPn / rupture).toBeCloseTo(1, 3);
    const anet = IPE300.a - 4 * 0.024 * IPE300.tf;
    const nuRd = (0.9 * anet * FUS * 1e3) / 1.25;
    expect(P / ratioOf(EC3, steelMember(true, { i: flanges, j: flanges })).ratio / Math.min(nuRd, IPE300.a * FYS * 1e3)).toBeCloseTo(1, 3);
    expect(Math.round(rupture)).toBe(890);
    expect(Math.round(nuRd)).toBe(1128);
    expect(ae / anet).toBeCloseTo(0.7575, 4);
  });
});

describe('C6 — gravity combinations, the factor sum at D = L and at D = 3L', () => {
  it('as each implemented basis writes them', () => {
    const ci = { present: { L: true, Lr: false, S: false, R: false, W: false, E: false, F: false, H: false }, maxLoKNm2: 2.5, earthPressurePermanent: true, hasGarageOrPublicAssembly: false };
    const sums = (id: string, annex?: string) => {
      const code = loadCodeFor(id) as { strength: (ci: never, input?: never) => { combinations: Array<{ terms: Array<{ symbol: string; factor: number }> }> } };
      const { combinations } = code.strength(ci as never, statedInput(code as never, { codeInput: { annex } }) as never);
      const at = (d: number) => Math.max(...combinations.map((c) => c.terms.reduce((s, t) => s + (t.symbol === 'D' ? t.factor * d : t.symbol === 'L' ? t.factor : 0), 0)));
      return [at(1), at(3)].map((v) => Math.round(v * 1000) / 1000);
    };
    expect(sums('cirsoc101-2025-basis')).toEqual([2.8, 5.2]);
    expect(sums('asce7-22-basis')).toEqual([2.8, 5.2]);
    expect(sums('en1990'), 'expression 6.10').toEqual([2.85, 5.55]);
    expect(sums('en1990', 'DE'), 'expression 6.10').toEqual([2.85, 5.55]);
    expect(sums('en1990', 'PL'), 'expressions 6.10a and 6.10b').toEqual([2.648, 5.1]);
    expect(sums('en1990-uk')).toEqual([2.749, 5.246]);
    expect(sums('ts500-2000-basis')).toEqual([3, 5.8]);
  });
});

describe('RELATIONS.md — shear without links, d = 500 mm, ρ = 1 %, f\'c 25 MPa', () => {
  it('CIRSOC 201-2025 (ACI 318-19) gives φVc/(bw·d) = 0.44 MPa, EN 1992-1-1 vRd,c = 0.57 MPa', () => {
    const bw = 0.3, d = 0.5, as = 0.01 * bw * d;
    const r = evaluateBeamSection({ edition: '2025', fc: 25e6, fy: 420e6, b: bw, h: 0.55, d, As: as })!;
    const v = r.phiVn / (bw * d) / 1e6;
    expect(v).toBeCloseTo(0.75 * 0.66 * Math.sqrt(2 / (1 + 0.004 * 500)) * Math.cbrt(0.01) * 5, 6);
    expect(Math.round(v * 100) / 100).toBe(0.44);
    const k = 1 + Math.sqrt(200 / 500);
    expect(Math.round(0.12 * k * Math.cbrt(100 * 0.01 * 25) * 100) / 100).toBe(0.57);
  });
});

describe('C7 — wind velocity pressure, 50 m/s, exposure C, sea level, flat site', () => {
  it('CIRSOC 102-2025 equals ASCE 7-22 with Kd above 5 m (zg rounded to 750 m against 2460 ft), and asks 1.8 % more below 4.57 m', () => {
    const cirsoc = (z: number) => cirsocQz(z, { basicSpeed: 50, exposure: 'C', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, structureKind: 'building', enclosure: 'enclosed', meanRoofHeight: 10 } as never);
    const asce = (z: number) => asceQz(z, { V: 50, exposure: 'C', kzt: 1, ke: 1 }) * KD_BUILDING;
    for (const z of [5, 10, 30]) expect(cirsoc(z) / asce(z)).toBeCloseTo((2460 * 0.3048 / 750) ** (2 / 9.8), 9);
    expect(cirsoc(3) / asce(3)).toBeCloseTo((5 / 4.572) ** (2 / 9.8) * (2460 * 0.3048 / 750) ** (2 / 9.8), 6);
    expect(Math.round((cirsoc(3) / asce(3) - 1) * 1000) / 10).toBe(1.8);
    expect(Math.round(cirsoc(10))).toBe(Math.round(0.613 * 2.41 * (10 / 750) ** (2 / 9.8) * 0.85 * 2500));
    expect(Math.round(cirsoc(10))).toBe(1301);
  });
});

describe('C8 — seismic coefficient, ASCE 7-22 against TBDY 2018 on the same SDS = 1.0 and SD1 = 0.4', () => {
  it('the same plateau and decay; TBDY asks 45 % more at 0.2 s (Ra rises from D = 3), ASCE 10 % more at 3 s (its floor)', () => {
    const spectrum = { ss: 1, s1: 0.4, fs: 1, f1: 1, sds: 1, sd1: 0.4, ta: 0.08, tb: 0.4, tl: 6 };
    const tbdy = (t: number) => tbdyBaseShear(1, saR(t, spectrum, 8, 3, 1), 1, 1).vt;
    const asce = (t: number) => responseCoefficient({ sds: 1, sd1: 0.4, r: 8, ie: 1, t, tl: 6 }).cs;
    expect(tbdy(0.2)).toBeCloseTo(1 / (3 + 5 * 0.5), 9);
    expect(asce(0.2)).toBeCloseTo(0.125, 9);
    expect(Math.round((tbdy(0.2) / asce(0.2) - 1) * 100)).toBe(45);
    for (const t of [0.4, 1.0]) expect(tbdy(t)).toBeCloseTo(asce(t), 9);
    expect(tbdy(3)).toBeCloseTo(0.04, 9);
    expect(asce(3)).toBeCloseTo(0.044, 9);
  });
});
