import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { setWorkingCountry } from '../../../store/working-country';
import { bindRole, defaultRegulations, REGULATIONS_SCHEMA_VERSION, type ProjectRegulations } from '../../../codes/roles';
import { JURISDICTIONS } from '../../../codes/jurisdictions';
import { regulationsStore } from '../../../store/regulations.svelte';
import '../../../store';
import { RULES, RuleCodeError, param, paramText, ruleStatusUnder, type Rule } from '../rules';
import { concreteRules, roofFactors, steelBasis } from '../project-basis';
import { knowledgeFor } from '../alternatives';
import { DEFAULT_BASIS, roofProfiles } from '../predimension';
import { parseBrief } from '../brief';
import { predimensionPlanBuilding } from '../plan-sizes';
import { parsePlanBuildingSpec } from '../../../pro/ai-building/plan-spec';

const withCodes = (rule: Rule, byCode: Rule['byCode']): Rule => ({ ...rule, byCode });

describe('a rule under a code', () => {
  it('is never read under a code it does not cover, one under which it failed, or with no code when it is a code\'s', () => {
    const r = RULES.rcSlabThickness;
    expect(() => param(r, 'oneWayMinM', 'cirsoc-301-2018')).toThrow(RuleCodeError);
    expect(() => param(r, 'oneWayMinM')).toThrow(RuleCodeError);
    expect(() => param(withCodes(r, { 'cirsoc-201-2025': { status: 'failed', reason: 'x' } as never }), 'oneWayMinM', 'cirsoc-201-2025')).toThrow(RuleCodeError);
    expect(() => paramText(RULES.trussChordArea, 'chordFamily', 'cirsoc-201-2025')).toThrow(RuleCodeError);
    expect(param(r, 'oneWayMinM', 'cirsoc-201-2025')).toBe(0.08);
  });

  it('a rule for any code is read with or without one', () => {
    expect(param(RULES.rcBeamLine, 'minRunM')).toBe(param(RULES.rcBeamLine, 'minRunM', 'en-1992-1-1'));
    expect(ruleStatusUnder(RULES.rcBeamLine, 'aci-318-19')?.status).toBe('experimental');
    expect(ruleStatusUnder(RULES.rcSlabThickness, 'aisc-360-10')).toBeNull();
  });
});

const HOME = defaultRegulations();
const bound = (roles: Partial<Record<'basis' | 'concrete', string>>): ProjectRegulations => ({
  ...HOME, ...Object.fromEntries(Object.entries(roles).map(([role, id]) => [role, { ...bindRole(role as 'basis', id), state: 'applied', configComplete: true, appliedAtRevision: 0 }])),
} as ProjectRegulations);

describe('what the steel options are sized on', () => {
  afterEach(() => setWorkingCountry('AR'));

  it('CIRSOC\'s own basis is the one the library was studied on, with no notice', () => {
    expect(steelBasis(HOME, 'cirsoc301-2018', 'iram-f24')).toEqual({ loadCode: 'cirsoc-101-2025', steelCode: 'cirsoc-301-2018', steelFyMPa: 240, steelGradeId: 'iram-f24' });
    const brief = parseBrief({ kind: 'truss', span_m: 18 });
    expect(knowledgeFor(brief, steelBasis(HOME, 'cirsoc301-2018', 'iram-f24')!).basis).toEqual({ loadCode: 'cirsoc-101-2025', steelCode: 'cirsoc-301-2018', steelFyMPa: 240, steelGradeId: 'iram-f24' });
  });

  // Dead and roof live of the governing gravity combination, from each code: ASCE 7-22 2.3.1(3), EN 1990 6.10b
  // (1.35·0.85 and 1.35·0.925 in the UK annex), TS 500, NBR 8800 Tabela 1, IS 800 Table 4, NTC-Criterios 3.4.1, NSR-10 B.2.4-3, E.090 1.4.1, NEC-SE-CG 3.4.3, BNBC 2020 Sec 2.7.3.1, ASCE 7-16 2.3.1(3) by BCP 2021 Section 1605.1, NCh 3171 9.1.1, APNB 1225002 2.3.1, TCVN 2737 Tables 1 and 4, SNI 1726 4.2.2.1.
  const FACTORS: Record<string, [number, number]> = {
    AR: [1.2, 1.6], US: [1.2, 1.6], EU: [1.35 * 0.85, 1.5], ES: [1.35 * 0.85, 1.5], IT: [1.35 * 0.85, 1.5], GB: [1.35 * 0.925, 1.5], TR: [1.4, 1.6], BR: [1.35, 1.5], IN: [1.5, 1.5], MX: [1.3, 1.5], CO: [1.2, 1.6], PE: [1.2, 1.6], EC: [1.2, 1.6], BD: [1.2, 1.6], PK: [1.2, 1.6], CL: [1.2, 1.6], BO: [1.2, 1.6], VN: [1.3, 1.3], ID: [1.2, 1.6],
  };
  it.each(JURISDICTIONS.map((j) => j.id))('in a new project of %s, its own load factors, resistance and grade', (country) => {
    setWorkingCountry(country);
    modelStore.clear();
    const factors = roofFactors(regulationsStore.roles)!;
    expect([factors.dead, factors.live]).toEqual(FACTORS[country]!.map((x) => expect.closeTo(x, 9)));
    const basis = steelBasis()!;
    expect(basis.steelFyMPa).toBeGreaterThan(200);
    if (['EU', 'GB', 'ES', 'IT'].includes(country)) expect(basis.steelCode).toBe('en-1993-1-1');
    if (country === 'AR') expect(basis.startingPoint).toBeUndefined();
    else {
      expect(basis).toMatchObject({ uls: factors });
      expect(`${basis.startingPoint!.loads} ${basis.startingPoint!.steel}`).not.toContain('CIRSOC');
    }
  });

  it('with no basis code ready there is nothing to size by', () => {
    expect(steelBasis({ ...HOME, basis: { ...HOME.basis, adapterId: null } } as ProjectRegulations)).toBeNull();
  });

  it('a lower fy asks for at least as heavy a chord: the grade reaches the sizing', () => {
    const c = { spanM: 24, bayM: 6, heightM: 6, deadKnM2: 0.5, liveKnM2: 0.96 };
    const at = (fy: number) => roofProfiles(c, { truss: 'flat', basis: { ...DEFAULT_BASIS, steelFyMPa: fy } }).value.chord;
    expect(at(240)).toBeDefined();
    expect(at(160)).not.toBe(at(355));
  });

  it('heavier factors or a lower resistance ask for at least as much chord', () => {
    const c = { spanM: 24, bayM: 6, heightM: 6, deadKnM2: 0.5, liveKnM2: 0.96 };
    const at = (uls: { dead: number; live: number }, phi: number) => roofProfiles(c, { truss: 'flat', basis: { ...DEFAULT_BASIS, uls, phi } }).value.chord;
    expect(at({ dead: 1.2, live: 1.6 }, 0.9)).toBe(roofProfiles(c, { truss: 'flat', basis: DEFAULT_BASIS }).value.chord);
    expect(at({ dead: 2.4, live: 3.2 }, 0.45)).not.toBe(at({ dead: 1.2, live: 1.6 }, 0.9));
  });
});

describe('the proportions of a concrete building', () => {
  const withConcrete = (adapterId: string) => { modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles: bound({ concrete: adapterId }) } as never; };
  beforeEach(() => { modelStore.clear(); });
  afterEach(() => setWorkingCountry('AR'));

  it('CIRSOC 201\'s stand as they are; under any other code they are a start its name is said with', () => {
    expect(concreteRules()).toEqual({ code: 'cirsoc-201-2025', note: null });
    withConcrete('eurocode');
    expect(concreteRules()).toMatchObject({ code: 'en-1992-1-1', note: { key: 'knowledge.basis.startingSizes', params: { code: expect.stringContaining('EN 1992') } } });
    withConcrete('aci-aisc');
    expect(concreteRules()).toMatchObject({ code: 'aci-318-19', note: { key: 'knowledge.basis.startingSizes', params: { code: expect.stringContaining('ACI 318') } } });
  });

  it.each(JURISDICTIONS.map((j) => j.id))('a building of %s is sized, never refused', (country) => {
    setWorkingCountry(country);
    modelStore.clear();
    const { code, note } = concreteRules();
    expect(note === null).toBe(country === 'AR');
    const s = parsePlanBuildingSpec({
      levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }],
      columns: [[0, 0], [5, 0], [0, 5], [5, 5]].map((at) => ({ at, b: 0.25, h: 0.25, from: 'PB', to: 'P1' })),
      beams: [[[0, 0], [5, 0]], [[0, 5], [5, 5]], [[0, 0], [0, 5]], [[5, 0], [5, 5]]].map(([from, to]) => ({ level: 'P1', from, to, b: 0.2, h: 0.3 })),
      slabs: [{ level: 'P1', at: [2.5, 2.5], thickness: 0.08 }], dead_load: 2, live_load: 2,
    });
    const r = predimensionPlanBuilding(s, { code });
    expect(r.rules.length).toBeGreaterThan(0);
  });
});
