import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { regulationsStore } from '../../../store/regulations.svelte';
import { bindRole, defaultRegulations, REGULATIONS_SCHEMA_VERSION } from '../../../codes/roles';
import '../../../store';
import { RULES, RuleCodeError, param, paramText, ruleStatusUnder, type Rule } from '../rules';
import { concreteCode, steelBasis } from '../project-basis';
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

describe('the project\'s codes reaching the knowledge', () => {
  it('the steel options are sized for the project\'s load and steel codes and the grade they are built in', () => {
    const b = steelBasis({ load: 'cirsoc101-2025-basis', steel: 'cirsoc301-2018', concrete: 'cirsoc' });
    expect(b).toEqual({ ok: true, value: { loadCode: 'cirsoc-101-2025', steelCode: 'cirsoc-301-2018', steelFyMPa: 240 } });
    const brief = parseBrief({ kind: 'truss', span_m: 18 });
    expect(knowledgeFor(brief, b.ok ? b.value : DEFAULT_BASIS).basis).toEqual(b.ok ? b.value : null);
  });

  it('refuses, saying which, a load or steel code the rules do not cover, never sizing under CIRSOC in its place', () => {
    expect(steelBasis({ load: 'en1990', steel: 'en1993-1-1', concrete: 'eurocode' })).toMatchObject({ ok: false, refusal: { key: 'knowledge.basis.noLoadCode', params: { code: 'en1990' } } });
    expect(steelBasis({ load: 'cirsoc101-2025-basis', steel: 'aisc360-22', concrete: 'cirsoc' })).toMatchObject({ ok: false, refusal: { key: 'knowledge.basis.noSteelCode', params: { code: 'aisc360-22' } } });
    // EN 1993-1-1 has steel rules but no resistance factors in the rules file: nothing could be sized under it.
    expect(steelBasis({ load: 'cirsoc101-2025-basis', steel: 'en1993-1-1', concrete: 'cirsoc' }).ok).toBe(false);
  });

  it('the concrete code is the project\'s, and one the rules do not cover is refused', () => {
    expect(concreteCode({ load: null, steel: 'cirsoc301-2018', concrete: 'cirsoc-2005' })).toEqual({ ok: true, value: 'cirsoc-201-2005' });
    expect(concreteCode({ load: null, steel: 'cirsoc301-2018', concrete: 'aci-aisc' })).toEqual({ ok: true, value: 'aci-318-19' });
    expect(concreteCode({ load: null, steel: 'cirsoc301-2018', concrete: null })).toMatchObject({ ok: false, refusal: { key: 'knowledge.basis.noConcreteCode' } });
  });

  it('a lower fy asks for at least as heavy a chord: the grade reaches the sizing', () => {
    const c = { spanM: 24, bayM: 6, heightM: 6, deadKnM2: 0.5, liveKnM2: 0.96 };
    const at = (fy: number) => roofProfiles(c, { truss: 'flat', basis: { ...DEFAULT_BASIS, steelFyMPa: fy } }).value.chord;
    expect(at(240)).toBeDefined();
    expect(at(160)).not.toBe(at(355));
  });

  it('a plan building sized under ACI 318-19 reads that code\'s parameters and says its rules are unverifiable there', () => {
    const s = parsePlanBuildingSpec({
      levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }],
      columns: [[0, 0], [5, 0], [0, 5], [5, 5]].map((at) => ({ at, b: 0.25, h: 0.25, from: 'PB', to: 'P1' })),
      beams: [[[0, 0], [5, 0]], [[0, 5], [5, 5]], [[0, 0], [0, 5]], [[5, 0], [5, 5]]].map(([from, to]) => ({ level: 'P1', from, to, b: 0.2, h: 0.3 })),
      slabs: [{ level: 'P1', at: [2.5, 2.5], thickness: 0.08 }], dead_load: 2, live_load: 2,
    });
    const r = predimensionPlanBuilding(s, { code: 'aci-318-19' });
    expect(r.rules.length).toBeGreaterThan(0);
    expect(r.rules.some((id) => Object.values(RULES).find((x) => x.id === id) && ruleStatusUnder(Object.values(RULES).find((x) => x.id === id)!, 'aci-318-19')?.status === 'unverifiable')).toBe(true);
  });
});

describe('the knowledge basis read from the project itself', () => {
  const withConcrete = (adapterId: string) => {
    const roles = defaultRegulations();
    roles.concrete = { ...bindRole('concrete', adapterId), state: 'applied', appliedAtRevision: 0 } as never;
    modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles } as never;
  };
  beforeEach(() => { modelStore.clear(); });

  it('a default project sizes steel by CIRSOC 101-2025 and 301-2018 and concrete by CIRSOC 201-2025', () => {
    expect(steelBasis()).toMatchObject({ ok: true, value: { loadCode: 'cirsoc-101-2025', steelCode: 'cirsoc-301-2018' } });
    expect(concreteCode()).toEqual({ ok: true, value: 'cirsoc-201-2025' });
  });

  it("a concrete code the app does not support is refused with the project's own reason, never sized as CIRSOC", () => {
    // CIRSOC 201-2005 cannot even be bound: its source is not supplied.
    expect(() => withConcrete('cirsoc-2005')).toThrow(/UNAVAILABLE_SOURCE/);
    for (const adapter of ['eurocode', 'aci-aisc']) {
      withConcrete(adapter);
      const r = concreteCode();
      expect(r.ok, adapter).toBe(false);
      if (!r.ok) expect(r.refusal.key, adapter).toBe(regulationsStore.concreteDesignProblem()!.key);
    }
  });
});
