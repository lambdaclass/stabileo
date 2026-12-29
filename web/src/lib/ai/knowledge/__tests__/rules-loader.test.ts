import { describe, expect, it } from 'vitest';
import rulesData from '../data/rules.json';
import { RULES, RULE_CODES, RULE_KEYS, codeParam, loadRules, param, paramList, paramText, type Rule } from '../rules';

const clone = () => JSON.parse(JSON.stringify(rulesData)) as { schema: string; rules: Array<Record<string, unknown>>; codes: Record<string, unknown> };

describe('the rules file', () => {
  it('holds every rule once, with the ids the drafts and the telemetry already use', () => {
    expect(Object.keys(RULES).sort()).toEqual([...RULE_KEYS].sort());
    const ids = Object.values(RULES).map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(RULES.trussFlatDepth.id).toBe('steel.truss.flat.depth');
    expect(RULES.buildingJoints.id).toBe('building.joints');
  });

  it('gives each rule its kind, the structures it is for and its status under each code, none checked yet', () => {
    for (const r of Object.values(RULES) as Rule[]) {
      expect(r.structureTypes.length, r.id).toBeGreaterThan(0);
      expect(Object.keys(r.byCode).length, r.id).toBeGreaterThan(0);
      for (const s of Object.values(r.byCode)) expect(['experimental', 'unverifiable']).toContain(s!.status);
    }
    expect(RULES.rcWallsBalanced.kind).toBe('conceptual');
    expect(RULES.trussFlatDepth.byCode['aisc-360-10']).toMatchObject({ status: 'unverifiable', reason: expect.stringMatching(/equivalence/) });
    expect(RULES.trussFlatDepth.byCode['en-1993-1-1']).toMatchObject({ criterion: 'passes' });
    expect(RULES.purlinSpan.byCode['cirsoc-303-2009']?.status).toBe('unverifiable');
    expect(RULES.rcBeamDepth.byCode['aci-318-19']?.status).toBe('unverifiable');
  });

  it("reads a coefficient, a code's override of it, and a code's own factors with where they are written", () => {
    expect(param(RULES.trussFlatDepth, 'depthDivisor', 'cirsoc-301-2018')).toBe(15);
    expect(paramText(RULES.trussChordArea, 'chordFamily', 'cirsoc-301-2018')).toBe('CFSHS');
    expect(paramList(RULES.frameSpacing, 'altBayOffsetsM', 'cirsoc-301-2018')).toEqual([-1, 0, 1.5]);
    expect(codeParam('cirsoc-101-2025', 'ulsDead')).toBe(1.2);
    expect(codeParam('cirsoc-101-2025', 'ulsLive')).toBe(1.6);
    expect(RULE_CODES['cirsoc-301-2018']!.ref).toMatch(/D\.2/);
    const r = { ...RULES.trussFlatDepth, byCode: { ...RULES.trussFlatDepth.byCode, 'en-1993-1-1': { status: 'experimental' as const, params: { depthDivisor: 11 } } } };
    expect(param(r, 'depthDivisor', 'en-1993-1-1')).toBe(11);
    expect(param(r, 'depthDivisor', 'cirsoc-301-2018')).toBe(15);
    expect(() => param(RULES.trussFlatDepth, 'nope', 'cirsoc-301-2018')).toThrow(/no number nope/);
  });

  it('refuses a file that does not keep to the schema, whole', () => {
    const wrong = (edit: (d: ReturnType<typeof clone>) => void) => { const d = clone(); edit(d); return () => loadRules(d); };
    expect(wrong((d) => { d.schema = 'stabileo.knowledge.rules/0'; })).toThrow(/schema/);
    expect(wrong((d) => { d.rules[0]!.structureTypes = ['steel.bridge']; })).toThrow(/structureTypes/);
    expect(wrong((d) => { d.rules[0]!.byCode = { 'aisc-360-10': { status: 'unverifiable' } }; })).toThrow(/says why/);
    expect(wrong((d) => { d.rules[0]!.byCode = { 'eurocode-9': { status: 'experimental' } }; })).toThrow(/byCode/);
    expect(wrong((d) => { d.rules[0]!.units = { ghost: 'm' }; })).toThrow(/names no parameter/);
    expect(wrong((d) => { d.rules[0]!.params = { depthDivisor: 'twelve', bad: {} }; })).toThrow(/params/);
    expect(wrong((d) => { d.rules.pop(); })).toThrow(/missing/);
    expect(wrong((d) => { d.rules.push({ ...d.rules[0]! }); })).toThrow(/twice/);
  });

  it('a rule cannot be called checked without the record of its verification', () => {
    const edited = (status: Record<string, unknown>) => { const d = clone(); d.rules[0]!.byCode = { 'cirsoc-301-2018': status } as never; return () => loadRules(d); };
    expect(edited({ status: 'checked' })).toThrow(/a checked rule carries its verification: date, engine, cases and report/);
    expect(edited({ status: 'checked', verification: { date: '2026-12-27', engine: 'dedaliano 0.1', cases: 12 } })).toThrow(/needs date, engine, cases and report/);
    expect(edited({ status: 'checked', verification: { date: '2026-12-27', engine: 'dedaliano 0.1', cases: 12, report: 'docs/knowledge/truss-depth.md' } })).not.toThrow();
  });

  it('none of the rules shipped claims a verification it does not have', () => {
    const entries = Object.values(loadRules(clone()).rules).flatMap((r) => Object.values(r.byCode));
    expect(entries.filter((e) => e.status === 'checked' && !e.verification)).toEqual([]);
    expect(entries.filter((e) => e.status === 'unverifiable' && !e.reason)).toEqual([]);
  });
});
