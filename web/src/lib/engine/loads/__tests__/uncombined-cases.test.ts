import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultCombinations, defaultLoadCases } from '../../../model/default-loads';
import { fixtureLoadCases, type JSONModel } from '../../../templates/load-fixture';
import { loadCasesOutOfCombinations } from '../uncombined-cases';

const D = { id: 1, type: 'D', name: 'Dead' }, L = { id: 2, type: 'L', name: 'Live' };
const on = (caseId?: number) => ({ data: { id: 1, ...(caseId === undefined ? {} : { caseId }) } });
const combo = (...ids: number[]) => ({ factors: ids.map((caseId) => ({ caseId, factor: 1.2 })) });
const names = (m: object) => loadCasesOutOfCombinations(m as never).map((c) => c.name);

describe('load cases that no combination takes', () => {
  it('names the ones with loads, and only them', () => {
    expect(names({ loadCases: [D, L], loads: [on(1), on(2)], combinations: [combo(1)] })).toEqual(['Live']);
    expect(names({ loadCases: [D, L], loads: [on(1)], combinations: [combo(1)] })).toEqual([]);
    expect(names({ loadCases: [D, L], loads: [on(1), on(2)], combinations: [combo(1), combo(1, 2)] })).toEqual([]);
  });
  it('reads a load with no case as the first one\'s, self-weight as a load, and a factor of zero as not taken', () => {
    expect(names({ loadCases: [D, L], loads: [on()], combinations: [combo(2)] })).toEqual(['Dead']);
    expect(names({ loadCases: [D, L], loads: [], combinations: [combo(2)], analysis: { selfWeight: [{ caseId: 1, factor: -1 }] } })).toEqual(['Dead']);
    expect(names({ loadCases: [D, L], loads: [on(2)], combinations: [{ factors: [{ caseId: 1, factor: 1.2 }, { caseId: 2, factor: 0 }] }] })).toEqual(['Live']);
  });
  it('says nothing of a model without combinations, a case others take in, one kept from solving or one with no action', () => {
    expect(names({ loadCases: [D, L], loads: [on(1), on(2)], combinations: [] })).toEqual([]);
    expect(names({ loadCases: [D, L, { id: 3, type: '', name: 'Both', includes: [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 1 }] }], loads: [on(1), on(2)], combinations: [combo(3)] })).toEqual([]);
    expect(names({ loadCases: [D, { ...L, solve: false }, { id: 3, type: 'other', name: 'Survey' }], loads: [on(1), on(2), on(3)], combinations: [combo(1)] })).toEqual([]);
  });

  const DIR = 'src/lib/templates/fixtures';
  it.each(readdirSync(DIR).filter((f) => f.endsWith('.json')))('the example %s leaves none out', (file) => {
    const json = JSON.parse(readFileSync(join(DIR, file), 'utf8')) as JSONModel;
    const { loadCases, combinations } = fixtureLoadCases(json, { loadCases: defaultLoadCases(), combinations: defaultCombinations() });
    expect(names({ loadCases, combinations, loads: json.loads, analysis: (json as { analysis?: unknown }).analysis })).toEqual([]);
  });
});
