import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { checkerFor, type SheetMember } from '../checkers';
import { STEEL_SHEET_CODE_LIST, type SteelSheetCode } from '../codes';
import type { CheckRow } from '../../design-contract';

const PROFILES = ['IPE 160', 'IPE 300', 'IPE 500', 'HEA 200', 'HEB 200', 'HEB 300', 'HF SHS 100x100x5', 'HF SHS 200x200x10', 'CHS 168.3x8'].filter((n) => profileByName(n));
const FACTORS = [0.5, 1, 1.5] as const;
interface Case { profile: string; L: number; fy: number; N: number; q: number; h: number; M: number }
const caseOf: fc.Arbitrary<Case> = fc.record({
  profile: fc.constantFrom(...PROFILES), L: fc.double({ min: 2, max: 8, noNaN: true }), fy: fc.constantFrom(235, 250, 275, 345, 355),
  N: fc.oneof({ weight: 5, arbitrary: fc.double({ min: -400, max: -5, noNaN: true }) }, { weight: 1, arbitrary: fc.double({ min: 5, max: 200, noNaN: true }) }), q: fc.double({ min: 0.5, max: 15, noNaN: true }), h: fc.double({ min: 0, max: 2, noNaN: true }), M: fc.double({ min: -20, max: 20, noNaN: true }),
});

/** One member per load level, side by side in one model: a column of its own section under N, two line loads and an end moment. */
function build(cases: readonly Case[], change: (c: Case) => Case = (c) => c): number[][] {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); verificationStore.clear(); uiStore.analysisMode = 'pro';
  const ids = cases.map((raw, i) => {
    const c = change(raw), p = profileByName(c.profile)!;
    const mat = modelStore.addMaterial({ name: `S${c.fy}`, e: 200000, nu: 0.3, rho: 0, fy: c.fy, fu: c.fy * 1.4 } as never);
    const sec = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
    return FACTORS.map((k, j) => {
      const y = i * 10 + j * 3;
      const a = modelStore.addNode(0, y, 0), b = modelStore.addNode(c.L, y, 0);
      modelStore.addSupport(a, 'custom3d' as never, undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } } as never);
      modelStore.addSupport(b, 'custom3d' as never, undefined, { dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false } } as never);
      const e = modelStore.addElement(a, b, 'frame');
      modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
      modelStore.addNodalLoad3D(b, k * c.N, 0, 0, 0, k * c.M, 0, 1);
      modelStore.addDistributedLoad3D(e, -k * c.h, -k * c.h, -k * c.q, -k * c.q, undefined, undefined, 1);
      return e;
    });
  });
  modelStore.model.combinations = [];
  modelStore.addCombination('1.0 D', [{ caseId: 1, factor: 1 }]);
  const run = modelStore.solveCombinations3D(false, false, true);
  if (!run || typeof run === 'string') throw new Error(String(run));
  resultsStore.setCombinationResults3D(run.perCase, run.perCombo, run.envelope);
  return ids;
}

const cases = fc.sample(caseOf, { seed: 360, numRuns: Number(process.env.SOUNDNESS_RUNS ?? 24) });
const NOT_STRENGTH = new Set(['steelSheet.check.deflection', 'steelSheet.check.slenderness', 'check.steel.E.2', 'check.steel.D.1']);
const strength = (m: SheetMember): CheckRow[] => m.rows.filter((r) => !NOT_STRENGTH.has(r.titleKey ?? ''));
const governing = (m: SheetMember) => Math.max(0, ...strength(m).map((r) => r.ratio ?? 0));
/** Below AISC's by what each code reads otherwise: E.090 has no reduction for a load on the top flange, and the powers of NTC-Acero 9.1.6 make a small ratio smaller. */
const LEAST: Record<SteelSheetCode, number> = { ...Object.fromEntries(STEEL_SHEET_CODE_LIST.map((c) => [c, 0.7])) as Record<SteelSheetCode, number>, 'e090-2006': 0.7, 'ntc-acero-2023': 0.45 };
const whole = (m: SheetMember) => strength(m).every((r) => r.ratio !== null);
/** These read lateral buckling with C1 = 1, and say so. */
const UNIFORM_MOMENT: ReadonlySet<SteelSheetCode> = new Set(['en1993-1-1', 'ce2021-steel', 'ntc2018-steel', 'is800-2007']);
const readAll = (ids: number[][]) => new Map(STEEL_SHEET_CODE_LIST.map((code) => [code, checkerFor(code).check(ids.flat())] as const));

describe('the fifteen steel codes on the same members', () => {
  let ids: number[][];
  let read: ReadonlyMap<SteelSheetCode, Map<number, SheetMember>>;
  beforeAll(async () => { await initSolver(); ids = build(cases); read = readAll(ids); }, 60_000);
  afterAll(() => { uiStore.analysisMode = '3d'; });
  const each = (code: SteelSheetCode, check: (c: Case, members: SheetMember[]) => void) => cases.forEach((c, i) => {
    try { check(c, ids[i]!.map((id) => read.get(code)!.get(id)!)); } catch (e) { throw new Error(`${JSON.stringify(c)}\n${(e as Error).message}`); }
  });

  it.each(STEEL_SHEET_CODE_LIST)('%s: every member is read, with finite ratios, a clause and an edition on each', (code) => {
    each(code, (_c, members) => {
      for (const m of members) {
        expect(strength(m).length).toBeGreaterThan(0);
        for (const r of strength(m)) {
          expect(r.clause, r.title).toBeTruthy();
          expect(r.edition, r.title).toBeTruthy();
          if (r.ratio !== null) { expect(Number.isFinite(r.ratio), r.title).toBe(true); expect(r.ratio).toBeGreaterThanOrEqual(0); expect(r.status === 'fail').toBe(r.ratio > 1); }
        }
      }
    });
  });

  it.each(STEEL_SHEET_CODE_LIST)('%s: more load never reads as less, and one and a half times the load never less than in proportion', (code) => {
    each(code, (_c, [half, one, more]) => {
      const [a, b, c] = [half!, one!, more!].map(governing) as [number, number, number];
      expect(Math.min(1.001, b)).toBeGreaterThanOrEqual(Math.min(1.001, a) - 1e-9);
      expect(Math.min(1.001, c)).toBeGreaterThanOrEqual(Math.min(1.001, b) - 1e-9);
      expect(Math.min(1.001, c)).toBeGreaterThanOrEqual(Math.min(1.001, 1.5 * b * 0.9));
    });
  });

  it('the codes agree on a member within what separates their safety factors', () => {
    const off: string[] = [];
    cases.forEach((c, i) => {
      const reference = read.get('aisc360-22')!.get(ids[i]![1]!)!, us = governing(reference);
      if (!whole(reference)) return;
      for (const code of STEEL_SHEET_CODE_LIST) {
        const m = read.get(code)!.get(ids[i]![1]!)!, own = governing(m);
        if (us > 0.02 && !(us > 1 && own > 1) && whole(m) && !(own / us > LEAST[code] && own / us < (UNIFORM_MOMENT.has(code) ? 3.2 : 1.5))) off.push(`${code} ${(own / us).toFixed(2)} (AISC ${us.toFixed(3)}) ${JSON.stringify(c)}`);
      }
    });
    expect(off).toEqual([]);
  });

  it('a stronger steel makes a member worse only by the step between two interaction formulas, and the bending turned over changes nothing', () => {
    const stronger = readAll(build(cases, (c) => ({ ...c, fy: c.fy * 1.25 })));
    const flipped = build(cases, (c) => ({ ...c, q: -c.q, h: -c.h, M: -c.M })), turned = readAll(flipped);
    const off: string[] = [];
    cases.forEach((c, i) => STEEL_SHEET_CODE_LIST.forEach((code) => {
      const at = (r: typeof read) => governing([...r.get(code)!.values()].find((m) => m.elementId === ids[i]![1])!);
      const was = at(read);
      if (at(stronger) > was * 1.1 + 1e-9) off.push(`${code} stronger ${was} → ${at(stronger)} ${JSON.stringify(c)}`);
      if (Math.abs(at(turned) - was) > 1e-6 * Math.max(1, was)) off.push(`${code} turned ${was} → ${at(turned)} ${JSON.stringify(c)}`);
    }));
    expect(flipped).toEqual(ids);
    expect(off).toEqual([]);
  }, 60_000);
});
