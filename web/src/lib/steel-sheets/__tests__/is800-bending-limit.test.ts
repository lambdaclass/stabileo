import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { checkerFor } from '../checkers';
import type { SteelSheetCode } from '../codes';
import { CE_STEEL_SHEET, EC3_SHEET, IS800_SHEET, NTC_STEEL_SHEET } from '../../engine/design/other-codes/steel-codes';
import { memberContexts, runOtherCode } from '../../engine/design/other-codes/run';
import type { OtherCode } from '../../engine/design/other-codes/types';

const FY = 275, GM0 = 1.1;

/** Moduli of an I section from its plates, without the root fillets, m³. */
function plates(h: number, b: number, tw: number, tf: number) {
  const web = h - 2 * tf;
  return {
    strong: { Ze: (b * h ** 3 - (b - tw) * web ** 3) / (6 * h), Zp: b * tf * (h - tf) + tw * web ** 2 / 4 },
    weak: { Ze: (2 * tf * b ** 3 + web * tw ** 3) / (6 * b), Zp: tf * b ** 2 / 2 + web * tw ** 2 / 4 },
  };
}

type Ends = 'supported' | 'cantilever' | 'clamped' | 'heldAlong' | 'heldAcross' | 'heldInRotation';
/** A short beam across one of its axes, braced throughout. */
function beam(name: string, axis: 'strong' | 'weak' | 'both', ends: Ends): number {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear();
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
  const p = profileByName(name)!;
  const mat = modelStore.addMaterial({ name: 'S275', e: 200000, nu: 0.3, rho: 0, fy: FY, fu: 430 } as never);
  const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(4, 0, 3);
  modelStore.addSupport(a, (ends === 'supported' ? 'pinned3d' : 'fixed3d') as never);
  if (ends === 'supported') modelStore.addSupport(b, 'custom3d' as never, undefined, { dofRestraints: { tx: false, ty: true, tz: true, rx: true, ry: false, rz: false } } as never);
  if (ends === 'clamped') modelStore.addSupport(b, 'fixed3d' as never);
  const only = { heldAlong: 'tx', heldAcross: 'ty', heldInRotation: 'rz' }[ends as string];
  if (only) modelStore.addSupport(b, 'custom3d' as never, undefined, { dofRestraints: { tx: false, ty: false, tz: false, rx: false, ry: false, rz: false, [only]: true } } as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  const c = modelStore.model.loadCases.find((x) => x.type === 'D')!.id;
  if (axis !== 'weak') modelStore.addDistributedLoad3D(e, 0, 0, -2, -2, undefined, undefined, c);
  if (axis !== 'strong') modelStore.addDistributedLoad3D(e, 2, 2, 0, 0, undefined, undefined, c);
  modelStore.model.combinations = [];
  modelStore.addCombination('D', [{ caseId: c, factor: 1 }]);
  const run = modelStore.solveCombinations3D(false, false, true);
  if (!run || typeof run === 'string') throw new Error(String(run));
  resultsStore.setCombinationResults3D(run.perCase, run.perCombo, run.envelope);
  return e;
}
const rows = (code: SteelSheetCode, id: number) => checkerFor(code).check([id]).get(id)!.rows;
const row = (code: SteelSheetCode, id: number, kind: string) => rows(code, id).find((r) => r.titleKey === `steelSheet.check.${kind}`)!;
const cap = (r: ReturnType<typeof row>) => (r.derivationMessages ?? []).filter((d) => d.key.startsWith('steelSheet.is800.cap'));

beforeAll(async () => { await initSolver(); });
afterAll(() => { uiStore.analysisMode = '3d'; modelStore.clear(); });

describe('IS 800:2007 8.2.1.2: Md under 1.2·Ze·fy/γm0 in a supported beam and 1.5·Ze·fy/γm0 in a cantilever', () => {
  it.each([['IPE 300', 0.3, 0.15, 0.0071, 0.0107], ['HEB 200', 0.2, 0.2, 0.009, 0.015]] as const)('%s about its weak axis', (name, h, b, tw, tf) => {
    const { Ze, Zp } = plates(h, b, tw, tf).weak, over = (w: number) => w * FY * 1000 / GM0;
    expect(Zp / Ze).toBeGreaterThan(1.5);
    for (const [ends, k, key] of [['supported', 1.2, 'capSupported'], ['clamped', 1.2, 'capSupported'], ['cantilever', 1.5, 'capCantilever']] as const) {
      const r = row('is800-2007', beam(name, 'weak', ends), 'flexureWeak');
      expect(r.clause).toBe('8.2.1.2');
      expect(r.capacity! / over(k * Ze), `${name}, ${ends}`).toBeCloseTo(1, 2);
      expect(cap(r).map((d) => d.key)).toEqual([`steelSheet.is800.${key}`]);
    }
  });

  it('a support that only holds the tip along the member leaves it a cantilever; one across it or in rotation does not', () => {
    for (const [ends, key] of [['cantilever', 'capCantilever'], ['heldAlong', 'capCantilever'], ['heldAcross', 'capSupported'], ['heldInRotation', 'capSupported']] as const) {
      const r = row('is800-2007', beam('IPE 300', 'weak', ends), 'flexureWeak');
      expect(cap(r).map((d) => d.key), ends).toEqual([`steelSheet.is800.${key}`]);
    }
  });

  it('one set of members read by several codes: the limit is said only by the one that has it', () => {
    beam('IPE 300', 'both', 'supported');
    const contexts = memberContexts(modelStore.model as never, resultsStore.perCombo3D as never, modelStore.model.combinations as never);
    const said = (code: OtherCode) => runOtherCode(code, contexts).rows.flatMap((m) => (m.status === 'checked' ? m.reading.rows ?? [] : [])).flatMap((x) => x.derivationMessages ?? []).filter((d) => d.key.startsWith('steelSheet.is800.cap')).length;
    expect(said(IS800_SHEET)).toBeGreaterThan(0);
    for (const code of [CE_STEEL_SHEET, NTC_STEEL_SHEET, EC3_SHEET]) expect(said(code)).toBe(0);
  });

  it('a tube, whose two axes pass the limit alike', () => {
    const e = beam('HF CHS 168.3x6.3', 'both', 'supported'), sec = modelStore.sections.get(modelStore.elements.get(e)!.sectionId)!;
    const d = 0.1683, t = 0.0063, Ze = Math.PI * (d ** 4 - (d - 2 * t) ** 4) / (32 * d), Zp = (d ** 3 - (d - 2 * t) ** 3) / 6;
    expect(sec.name).toContain('168.3');
    expect(Zp / Ze).toBeGreaterThan(1.2);
    for (const kind of ['flexureStrong', 'flexureWeak']) {
      const r = row('is800-2007', e, kind);
      expect(r.capacity! / (1.2 * Ze * FY * 1000 / GM0)).toBeCloseTo(1, 2);
      expect(cap(r)).toHaveLength(1);
    }
  });

  it('about the strong axis an I section is under the limit, and its strength is the plastic one', () => {
    const { Ze, Zp } = plates(0.3, 0.15, 0.0071, 0.0107).strong;
    expect(Zp / Ze).toBeLessThan(1.2);
    for (const ends of ['supported', 'cantilever'] as const) {
      const e = beam('IPE 300', 'strong', ends);
      expect(cap(row('is800-2007', e, 'flexureStrong'))).toEqual([]);
      expect(row('is800-2007', e, 'flexureStrong').ratio! / row('en1993-1-1', e, 'flexureStrong').ratio!).toBeLessThanOrEqual(GM0 + 1e-9);
    }
  });

  it('reaches bending in both directions, and leaves EN 1993-1-1 and its national annexes as they were', () => {
    const { Ze, Zp } = plates(0.3, 0.15, 0.0071, 0.0107).weak;
    const e = beam('IPE 300', 'both', 'supported');
    const eu = row('en1993-1-1', e, 'interaction').ratio!, is = row('is800-2007', e, 'interaction').ratio!;
    expect(is / eu).toBeGreaterThan(GM0 * 1.02);
    for (const code of ['en1993-1-1', 'ce2021-steel', 'ntc2018-steel'] as const) {
      const r = row(code, e, 'flexureWeak');
      expect(cap(r)).toEqual([]);
      expect(r.capacity! / (Zp * FY * 1000 / (code === 'en1993-1-1' ? 1 : 1.05))).toBeCloseTo(1, 1);
      expect(r.capacity!).toBeGreaterThan(1.2 * Ze * FY * 1000 / 1.05);
    }
  });
});
