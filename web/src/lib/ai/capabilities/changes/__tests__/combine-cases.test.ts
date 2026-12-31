import { describe, expect, it } from 'vitest';
import '../../../../store/index';
import { loadCodeFor } from '../../../../codes/families';
import type { CombinationCode } from '../../../../codes/families/load-codes';
import { EngineMessageError } from '../../../../codes/message';
import { JURISDICTIONS } from '../../../../codes/jurisdictions';
import { expandCombinations, presentSymbols, type CombinationCase } from '../../../../engine/loads/combination-cases';
import { loadCasesOutOfCombinations } from '../../../../engine/loads/uncombined-cases';
import { applyChanges } from '../apply';
import { DEFAULT_GRADES } from '../refs';

interface Combo { id: number; name: string; factors: Array<{ caseId: number; factor: number }>; origin?: { code: string; purpose: string; edited?: true }; method?: string }
const CASES: CombinationCase[] = [{ id: 1, type: 'D', name: 'Dead' }, { id: 2, type: 'L', name: 'Live' }, { id: 3, type: 'W', name: 'Wind +X' }, { id: 4, type: 'W', name: 'Wind -X' }, { id: 5, type: 'E', name: 'Earthquake X' }, { id: 6, type: 'S', name: 'Snow' }];
const BASES = [...new Set(Object.values(JURISDICTIONS).flatMap((j) => (j as { options?: readonly string[] }).options ?? []))].map((id) => loadCodeFor(id)).filter((m): m is CombinationCode => m?.role === 'basis');

function written(basis: CombinationCode, cases: readonly CombinationCase[], purposes: ReadonlyArray<'strength' | 'service'> = ['strength']): Combo[] {
  const ci = { present: presentSymbols(cases) };
  return purposes.flatMap((purpose) => expandCombinations((purpose === 'strength' ? basis.strength(ci).combinations : basis.service(ci)), cases, { bothSenses: { E: true } })
    .map((c) => ({ name: c.name, factors: c.factors, origin: { code: basis.adapterId, family: basis.family, edition: basis.edition, rule: c.specId, purpose } })))
    .map((c, k) => ({ id: k + 1, ...c }));
}
const load = (id: number, caseId: number) => ({ type: 'nodal3d', data: { id, nodeId: 2, fx: 0, fy: 0, fz: -1, mx: 0, my: 0, mz: 0, caseId } });
function model(cases: readonly CombinationCase[], combinations: Combo[], over: object = {}) {
  return {
    analysisMode: '3d',
    nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: 4 }]],
    materials: [[1, { id: 1, name: 'Steel A36', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }]],
    sections: [[1, { id: 1, name: 'IPE 300', a: 0.00538, iy: 0.0000836, iz: 0.00000604, j: 0.0000002, h: 0.3, b: 0.15 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
    loadCases: cases, combinations, loads: cases.map((c, k) => load(k + 1, c.id)), ...over,
  };
}
const addCase = (c: Omit<CombinationCase, 'id'>) => [{ do: 'add', what: 'load_case', data: c }, { do: 'add', what: 'load', data: { type: 'nodal3d', node: 2, case: c.name, fz: -1 } }];
const after = (m: object, changes: unknown[], basis?: string) => { const d = applyChanges(m as never, changes, { ...DEFAULT_GRADES, basis }); return { combos: d.snapshot.combinations as Combo[], snapshot: d.snapshot, left: d.notes.uncombined }; };
const key = (c: Combo) => c.factors.filter((f) => f.factor !== 0).map((f) => `${f.caseId}:${+f.factor.toFixed(4)}`).sort().join(' ');
const set = (combos: readonly Combo[]) => [...new Set(combos.map(key))].sort();

describe('a load case added by an edit enters the combinations of the model', () => {
  it('has the basis codes of every country to try', () => {
    expect(BASES.length).toBeGreaterThanOrEqual(9);
  });

  const lists = (basis: CombinationCode) => [CASES, ...['S', 'E'].map((type) => CASES.filter((c) => c.type !== type))].filter((cases) => {
    try { return written(basis, cases, ['strength', 'service']).length > 0; } catch (e) { if (e instanceof EngineMessageError) return false; throw e; }
  });

  it.each(BASES.map((b) => [b.adapterId, b] as const))('%s: the combinations its rules write with that action are all there, whichever comes last', (_id, basis) => {
    const purposes = ['strength', 'service'] as const;
    expect(lists(basis).length).toBeGreaterThan(0);
    for (const all of lists(basis)) for (const type of new Set(all.slice(1).map((c) => c.type))) {
      const others = all.filter((c) => c.type !== type), mates = all.filter((c) => c.type === type);
      const start = written(basis, others, purposes);
      const { combos, snapshot, left } = after(model(others, start), mates.flatMap(({ id: _i, ...c }) => addCase(c)));
      expect(left).toEqual([]);
      const named = (list: readonly Combo[], from: readonly CombinationCase[]) => {
        const name = new Map(from.map((c) => [c.id, c.name]));
        return new Set(list.map((c) => c.factors.filter((f) => f.factor !== 0).map((f) => `${name.get(f.caseId)}:${+f.factor.toFixed(4)}`).sort().join(' ')));
      };
      const now = named(combos, snapshot.loadCases as CombinationCase[]);
      const missing = [...named(written(basis, [...others, ...mates], purposes), all)].filter((k) => !now.has(k));
      expect(missing, `${type} added last to ${others.map((c) => c.type).join(' ')}`).toEqual([]);
      expect(combos.slice(0, start.length)).toEqual(start);
      expect(loadCasesOutOfCombinations(snapshot as never)).toEqual([]);
      expect(new Set(combos.map((c) => c.id)).size).toBe(combos.length);
    }
  });

  it.each([['DE', '1:1.35 2:1.5'], ['SE', '1:1.2015 2:1.5'], ['PL', '1:1.1475 2:1.5'], [undefined, '1:1.35 2:1.5']])('with Eurocode loads in %s, a live load takes the permanent factor of that annex', (annex, want) => {
    const dead = CASES.slice(0, 1), start = [{ id: 1, name: '1.35 D', factors: [{ caseId: 1, factor: 1.35 }], origin: { code: 'en1990', family: 'eurocode', edition: '2002', rule: '6.10a-1', purpose: 'strength' } }];
    const regulations = { version: 2, roles: { basis: { adapterId: 'en1990', settings: annex ? { codeInput: { annex } } : {} } } };
    const { combos, left } = after(model(dead, start, { regulations }), addCase({ type: 'L', name: 'Live' }), 'en1990');
    expect(left).toEqual([]);
    const live = combos.filter((c) => c.factors.some((f) => f.caseId !== 1 && f.factor === 1.5)).map((c) => c.factors.map((f) => `${f.caseId === 1 ? 1 : 2}:${f.factor}`).sort().join(' '));
    expect(live).toContain(want);
    expect(Math.max(...live.map((k) => Number(k.split(' ')[0]!.slice(2))))).toBeCloseTo(Number(want.split(' ')[0]!.slice(2)), 9);
  });

  it('says it when the code does not combine that action, and leaves the combinations as they were', () => {
    const basis = BASES.find((b) => b.adapterId === 'nbr8681-basis')!;
    const start = written(basis, CASES.slice(0, 2));
    const { combos, left } = after(model(CASES.slice(0, 2), start), addCase({ type: 'S', name: 'Snow' }));
    expect([left, combos]).toEqual([['Snow'], start]);
  });

  const cirsoc = BASES.find((b) => b.adapterId === 'cirsoc101-2025-basis')!;

  it('goes beside the case of the same action, with its factor', () => {
    const start = written(cirsoc, CASES.slice(0, 3));
    const { combos } = after(model(CASES.slice(0, 3), start), addCase({ type: 'L', name: 'Mezzanine' }));
    expect(combos).toHaveLength(start.length);
    combos.forEach((c, k) => {
      const live = start[k]!.factors.find((f) => f.caseId === 2);
      expect(c.factors).toEqual(live ? [...start[k]!.factors, { caseId: 4, factor: live.factor }] : start[k]!.factors);
    });
  });

  it('is one more direction, never added to another one', () => {
    const start = written(cirsoc, CASES.slice(0, 3));
    const { combos } = after(model(CASES.slice(0, 3), start), addCase({ type: 'W', name: 'Wind +Y' }));
    const winds = (c: Combo) => c.factors.filter((f) => (f.caseId === 3 || f.caseId === 4) && f.factor !== 0).length;
    expect(combos.every((c) => winds(c) <= 1)).toBe(true);
    const of = (id: number) => combos.filter((c) => c.factors.some((f) => f.caseId === id)).map((c) => c.factors.map((f) => `${f.caseId === id ? 'W' : f.caseId}:${f.factor}`).join(' '));
    expect(of(4)).toEqual(of(3));
    expect(of(4).length).toBeGreaterThan(0);
  });

  it('keeps the vertical part of the earthquake written into the dead load', () => {
    const cases = [CASES[0]!, CASES[4]!];
    const start = written(cirsoc, cases).map((c) => (c.factors.some((f) => f.caseId === 5) ? { ...c, factors: c.factors.map((f) => (f.caseId === 1 ? { ...f, factor: +(f.factor + (f.factor >= 1 ? 0.14 : -0.14)).toFixed(4) } : f)) } : c));
    const { combos } = after(model(cases, start), addCase({ type: 'L', name: 'Live' }));
    const both = combos.filter((c) => c.factors.some((f) => f.caseId === 5) && c.factors.some((f) => f.caseId === 6));
    expect(both.length).toBeGreaterThanOrEqual(2);
    expect(new Set(both.map((c) => c.factors.find((f) => f.caseId === 1)!.factor))).toEqual(new Set([1.34]));
    expect(new Set(both.map((c) => Math.sign(c.factors.find((f) => f.caseId === 5)!.factor)))).toEqual(new Set([1, -1]));
  });

  it('takes the snow it is given beside an earthquake, though the rule is written on a flat roof\'s', () => {
    const cases = [CASES[0]!, CASES[4]!];
    const { combos, left } = after(model(cases, written(cirsoc, cases)), addCase({ type: 'S', name: 'Snow' }));
    expect(left).toEqual([]);
    expect(combos.some((c) => c.factors.some((f) => f.caseId === 5) && c.factors.some((f) => f.caseId === 6 && f.factor === 0.2))).toBe(true);
  });

  it('files the new ones where design and the service checks read them', () => {
    const start = written(cirsoc, CASES.slice(0, 1), ['strength', 'service']);
    const strength = start.filter((c) => c.origin!.purpose === 'strength').map((c) => c.id), service = start.filter((c) => c.origin!.purpose === 'service').map((c) => c.id);
    const { combos, snapshot } = after(model(CASES.slice(0, 1), start, { resultScopes: { active: strength, envelopes: [{ id: 1, name: 'SLS', purpose: 'service', comboIds: service }] } }), addCase({ type: 'L', name: 'Live' }));
    const scopes = snapshot.resultScopes as { active: number[]; envelopes: Array<{ comboIds: number[] }> };
    const ids = (p: string) => combos.filter((c) => c.origin!.purpose === p).map((c) => c.id);
    expect(ids('strength').length).toBeGreaterThan(strength.length);
    expect(scopes.active).toEqual(ids('strength'));
    expect(scopes.envelopes[0]!.comboIds).toEqual(ids('service'));
  });

  it('takes the rules of the project\'s code when the combinations were written by hand, and says it when there is none', () => {
    const own: Combo[] = [{ id: 1, name: 'Mine', factors: [{ caseId: 1, factor: 1.4 }] }];
    const m = model(CASES.slice(0, 1), own);
    expect(after(m, addCase({ type: 'L', name: 'Live' }), cirsoc.adapterId).combos.some((c) => key(c) === '1:1.2 2:1.6')).toBe(true);
    const none = after(m, addCase({ type: 'L', name: 'Live' }));
    expect([none.left, none.combos]).toEqual([['Live'], own]);
  });

  it('leaves alone a model with no combinations, a case left out before, and one the same edit combined', () => {
    expect(after(model(CASES.slice(0, 1), []), addCase({ type: 'L', name: 'Live' })).combos).toEqual([]);
    const start = written(cirsoc, CASES.slice(0, 1));
    const old = after(model(CASES.slice(0, 2), start), [{ do: 'set', what: 'member', where: {}, data: { section: 'IPE 200' } }]);
    expect([old.combos, old.left]).toEqual([start, []]);
    const said = after(model(CASES.slice(0, 1), start), [...addCase({ type: 'L', name: 'Live' }), { do: 'add', what: 'combination', data: { name: 'Mine', factors: [{ case: 'Dead', factor: 1.2 }, { case: 'Live', factor: 1.6 }] } }]);
    expect(said.combos).toHaveLength(start.length + 1);
  });

  it('gives no new combination the id of one the same edit took out', () => {
    const start = written(BASES[0]!, CASES.slice(0, 2)), top = start.at(-1)!;
    const { combos } = after(model(CASES.slice(0, 2), start), [{ do: 'remove', what: 'combination', where: { ids: [top.id] } }, ...addCase({ type: 'W', name: 'Wind' })]);
    expect(combos.length).toBeGreaterThan(start.length - 1);
    expect(combos.map((c) => c.id)).not.toContain(top.id);
  });

  it('writes no combination twice and each with its factors as numbers', () => {
    const { combos } = after(model(CASES.slice(0, 1), written(cirsoc, CASES.slice(0, 1))), [...addCase({ type: 'L', name: 'Live' }), ...addCase({ type: 'W', name: 'Wind +X' }), ...addCase({ type: 'W', name: 'Wind +Y' }), ...addCase({ type: 'S', name: 'Snow' })]);
    expect(set(combos)).toHaveLength(combos.length);
    expect(combos.every((c) => c.factors.every((f) => Number.isFinite(f.factor)) && c.name.trim() !== '')).toBe(true);
    for (const id of [2, 3, 4, 5]) expect(combos.some((c) => c.factors.some((f) => f.caseId === id)), `case ${id}`).toBe(true);
  });
});
