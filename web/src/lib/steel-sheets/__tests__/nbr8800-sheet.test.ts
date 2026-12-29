import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { buildSheet } from '../sheet';
import { GAMMA_A1, flangeBucklingMn, nbr8800Rows, webShearRd, weakAxisRd } from '../../engine/design/nbr8800';
import type { CheckRow } from '../../design-contract';
import { STEEL_SHEET_CODES } from '../codes';

function solve(): void {
  const combo = modelStore.solveCombinations3D(false, false, true);
  if (!combo || typeof combo === 'string') throw new Error(String(combo));
  resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
}

/** A 2 m beam of `name`, fixed at one end and pinned at the other, loaded across both its axes. */
function beam(name: string): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear();
  const mat = modelStore.addMaterial({ name: 'ASTM A572-50', e: 200000, nu: 0.3, rho: 0, fy: 250, fu: 400 } as never);
  const p = profileByName(name)!;
  const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(2, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  modelStore.addDistributedLoad3D(e, 0, 0, -0.2, -0.2, undefined, undefined, 1);
  modelStore.addDistributedLoad3D(e, 0, -0.1, 0, 0, undefined, undefined, 1);
  solve();
  return e;
}

const member = (code: 'nbr8800-2024' | 'nbr8800-2008' | 'aisc360-22', id: number) => buildSheet(code).pieces.flatMap((p) => p.members).find((x) => x.elementId === id)!;
const row = (rows: readonly CheckRow[], key: string, title?: string) => rows.find((r) => r.titleKey === `steelSheet.check.${key}` && (!title || r.title === title))!;
const P = { Fy: 250, Fu: 400, E: 200000, A: 28.5e-4, Iz: 1943e-8, Iy: 142e-8, h: 0.2, b: 0.1, tw: 0.0056, tf: 0.0085, Zx: 220.6e-6, Sx: 194.3e-6, Zy: 44.6e-6, Sy: 28.5e-6, Lb: 2 } as never;

describe('NBR 8800:2008 read through AISC 360-22', () => {
  it('web shear of 5.4.3.1 and the weak axis of Tabela G.1 from the section', () => {
    expect(webShearRd(P)).toBeCloseTo(0.6 * 0.2 * 0.0056 * 250 * 1000 / GAMMA_A1, 6);
    expect(weakAxisRd(P)).toBeCloseTo(1.5 * 28.5e-6 * 250 * 1000 / GAMMA_A1, 6);
    expect(STEEL_SHEET_CODES['nbr8800-2008']).toMatchObject({ country: 'BR', regulation: 'nbr-8800', edition: '2008' });
  });

  it('flange local buckling of Tabela G.1, note 6: rolled and welded, both axes', () => {
    const I = { ...(P as object), b: 0.2, h: 0.19, tw: 0.0065, tf: 0.01, Zx: 429.5e-6, Sx: 388.6e-6, Zy: 203.8e-6, Sy: 133.6e-6, Fy: 345 } as Record<string, unknown>;
    const fl = (o: object) => flangeBucklingMn({ ...I, ...o } as never, 429.5e-6, 388.6e-6);
    const lp = 0.38 * Math.sqrt(200000 / 345), lr = 0.83 * Math.sqrt(200000 / 241.5), mpl = 429.5e-3 * 345, mr = 0.7 * 388.6e-3 * 345;
    expect(fl({})).toBeCloseTo(mpl - (mpl - mr) * (10 - lp) / (lr - lp), 9);
    expect(fl({ tf: 0.02 })).toBeCloseTo(mpl, 9);
    expect(fl({ tf: 0.004 })).toBeCloseTo(0.69 * 200000 * 388.6e-3 / 625, 9);
    const kc = 4 / Math.sqrt(170 / 6.5);
    expect(fl({ builtUp: true, tf: 0.004, hw: 0.17 })).toBeCloseTo(0.9 * 200000 * Math.min(0.76, kc) * 388.6e-3 / 625, 9);
    const [strong] = nbr8800Rows([{ code: 'aisc-360', edition: '2022', clause: 'F3', title: '', titleKey: 'steelSheet.check.flexureStrong', inputs: [], demand: 50, capacity: 132, ratio: 50 / 132, status: 'ok' }], { inputs: [I as never] });
    expect(strong!.capacity).toBeCloseTo(fl({}) / GAMMA_A1, 9);
    expect(strong!.ratio).toBeCloseTo(50 * GAMMA_A1 / fl({}), 9);
    expect(weakAxisRd(I as never)).toBeCloseTo(flangeBucklingMn(I as never, 203.8e-6, 133.6e-6) / GAMMA_A1, 9);
  });

  it('the welded VS 550x64 of UFPR\'s Capítulo 5, example 5.1: MRd = 359.37 kN·m by FLM', () => {
    const vs = { Fy: 250, E: 200000, h: 0.55, hw: 0.531, b: 0.25, tw: 0.0063, tf: 0.0095, builtUp: true };
    expect(Math.abs(flangeBucklingMn(vs as never, 1730e-6, 1550e-6) / 1.1 - 359.37)).toBeLessThan(0.3);
  });

  it('holds what it writes otherwise, and the interaction with it', () => {
    const r = (titleKey: string, clause: string, ratio = 0.5, title = ''): CheckRow => ({ code: 'aisc-360', edition: '2022', clause, title, titleKey: `steelSheet.check.${titleKey}`, inputs: [], demand: 1, capacity: 2, ratio, status: 'ok' });
    const rows = nbr8800Rows([r('tension', 'D2'), r('compression', 'E7'), r('flexureStrong', 'F2'), r('interaction', 'H1-1a')], { inputs: [P] });
    expect(rows.map((x) => x.code)).toEqual(['nbr-8800', 'nbr-8800', 'nbr-8800', 'nbr-8800']);
    expect(rows[0]!.ratio).toBeCloseTo(0.5 * 0.75 * 1.35, 9);
    expect(rows[1]!.status).toBe('unsupported');
    expect(rows[2]!.ratio).toBeCloseTo(0.5 * 0.9 * GAMMA_A1, 9);
    expect(rows[3]!.status).toBe('unsupported');
    const refused = { ...r('compression', 'E3'), ratio: null, status: 'unsupported' as const, derivationMessages: [{ key: 'engine.reason' }] };
    const slender = { ...r('slenderness', 'D.1', 1.1), status: 'nearLimit' as const };
    const { capacity: _capacity, ...blank } = r('flexureWeak', 'F6');
    const [kept, recommended, noCapacity] = nbr8800Rows([refused, slender, blank], { inputs: [P] });
    expect(kept).toMatchObject({ code: 'nbr-8800', ratio: null, status: 'unsupported', derivationMessages: [{ key: 'engine.reason' }] });
    expect(recommended).toMatchObject({ clause: '5.2.8', ratio: 1.1, status: 'nearLimit' });
    expect(noCapacity!.status).toBe('unsupported');
    const noncompact = nbr8800Rows([r('flexureStrong', 'F5'), r('compression', 'E3')], { inputs: [P] });
    expect(noncompact[0]!.status).toBe('unsupported');
    expect(noncompact[1]!.ratio).toBeCloseTo(0.5 * 0.99, 9);
  });
});

describe('NBR 8800:2008, what the reviews asked of the reading', () => {
  const r = (titleKey: string, clause: string, ratio = 0.5, title = ''): CheckRow => ({ code: 'aisc-360', edition: '2022', clause, title, titleKey: `steelSheet.check.${titleKey}`, inputs: [], demand: 1, capacity: 2, ratio, status: 'ok' });
  const TUBE = { Fy: 250, Fu: 400, E: 200000, A: 30e-4, Iz: 2000e-8, Iy: 700e-8, h: 0.3, b: 0.1, tw: 0.0045, tf: 0.008, Lb: 2, shape: 'RHS' } as never;

  it('a tube\'s walls swap roles about the weak axis: its deep sides, compact as webs, are slender flanges there', () => {
    const [strong, weak] = nbr8800Rows([r('flexureStrong', 'F7'), r('flexureWeak', 'F7')], { inputs: [TUBE] });
    expect(strong!.ratio).toBeCloseTo(0.5 * 0.9 * GAMMA_A1, 9);
    expect(weak!.status).toBe('unsupported');
  });

  it('weak-axis shear by its clause, G6, whatever its title says', () => {
    const [g6] = nbr8800Rows([r('shear', 'G6', 0.5, 'Cortante, eje débil')], { inputs: [P] });
    expect(g6!.ratio).toBeCloseTo(0.5 * 0.9 * GAMMA_A1, 9);
  });

  it('holds what it cannot read: a tube without the moduli for the 1.50·W cap, no weak-axis moduli, a row of a kind it does not know; an I takes its moduli from its plates', () => {
    const { Zx: _zx, ...noZ } = P as unknown as Record<string, unknown>;
    expect(nbr8800Rows([r('flexureStrong', 'F2')], { inputs: [noZ as never] })[0]!.ratio).toBeCloseTo(0.5 * 0.9 * GAMMA_A1, 9);
    expect(nbr8800Rows([r('flexureStrong', 'F2')], { inputs: [{ ...TUBE as object, Iz: undefined } as never] })[0]!.status).toBe('unsupported');
    const bare = { ...(P as unknown as Record<string, unknown>), Zy: undefined, Sy: undefined, Iy: undefined };
    expect(weakAxisRd(bare as never)).toBeNull();
    const [odd] = nbr8800Rows([r('webCrippling', 'J10.3')], { inputs: [P] });
    expect(odd).toMatchObject({ status: 'unsupported', clause: 'J10.3' });
  });

  it('reads every input the verdict rests on and keeps the least capacity', () => {
    const thin = { ...(P as unknown as Record<string, unknown>), tw: 0.004 } as never;
    const [one] = nbr8800Rows([r('shear', 'G2.1(b)')], { inputs: [P, thin] });
    expect(one!.capacity).toBeCloseTo(Math.min(webShearRd(P), webShearRd(thin)), 9);
  });
});

describe('the steel sheets under NBR 8800:2008', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('a compact I beam: AISC 360-22 over γa1 = 1.10, the weak axis and the web shear of NBR 8800', () => {
    const e = beam('IPE 200');
    const us = member('aisc360-22', e), br = member('nbr8800-2008', e);
    const strength = (rows: readonly CheckRow[]) => rows.filter((r) => r.titleKey !== 'steelSheet.check.deflection');
    expect(strength(br.rows).every((r) => r.code === 'nbr-8800' && r.edition === '2008')).toBe(true);
    expect(row(br.rows, 'flexureStrong').ratio!).toBeCloseTo(0.9 * GAMMA_A1 * row(us.rows, 'flexureStrong').ratio!, 6);
    const weak = row(br.rows, 'flexureWeak');
    expect(weak.status).not.toBe('unsupported');
    expect(weak.capacity!).toBeLessThanOrEqual(1.5 * 28.5e-6 * 250 * 1000 / GAMMA_A1 * 1.02);
    expect(row(br.rows, 'interaction').status).not.toBe('unsupported');
    const shear = row(br.rows, 'shear');
    expect(shear.ratio!).toBeCloseTo(shear.demand! / shear.capacity!, 6);
    expect(shear.clause).toBe('5.4.3');
  });
});

describe('the steel sheets under NBR 8800:2024', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it.each(['IPE 200', 'UPN 200'])('%s across both axes: its own clauses, both shears, every number finite', (name) => {
    const e = beam(name), m = member('nbr8800-2024', e), rows = m.rows.filter((r) => r.titleKey !== 'steelSheet.check.deflection');
    expect(rows.every((r) => r.code === 'nbr-8800' && r.edition === '2024' && /^(5\.|D\.|E\.)/.test(r.clause!))).toBe(true);
    const strong = row(rows, 'flexureStrong'), web = row(rows, 'shear'), flanges = row(rows, 'shear', 'Shear, weak axis');
    for (const r of [strong, row(rows, 'flexureWeak'), web, flanges]) expect(r.ratio!).toBeCloseTo(r.demand! / r.capacity!, 6);
    expect(row(rows, 'interaction').ratio!).toBeCloseTo(strong.ratio! + row(rows, 'flexureWeak').ratio!, 2);
    expect(strong.derivationMessages!.some((x) => x.key === 'nbr88.m.flt')).toBe(true);
    if (name === 'IPE 200') expect(web.capacity!).toBeCloseTo(0.6 * 200 * 5.6 * 250 / 1.1 / 1e3, 3);
  });

  it('a compact beam with no reduction agrees with AISC 360-22 over γa1', () => {
    const e = beam('IPE 200'), us = member('aisc360-22', e), br = member('nbr8800-2024', e);
    expect(row(br.rows, 'flexureStrong').capacity! * GAMMA_A1).toBeLessThanOrEqual(row(us.rows, 'flexureStrong').capacity! / 0.9 * (1 + 1e-6));
  });
});
