/**
 * Each family's plan, every action on, says only its own codes: no CIRSOC or INPRES clause, ref,
 * string or message, and every case and combination from the family bound. The other way round,
 * a CIRSOC plan cites no other family. (The dialog's panes: `e2e/pro-load-families.spec.ts`.)
 */
import { describe, expect, it } from 'vitest';
import { buildLoadPlan, type LoadPlanInput } from '../../engine/loads/load-plan';
import { teAllAt } from '../../i18n/engine-text';
import type { EngineMessage } from '../message';
import { FAMILY_STACKS, type LoadFamilyChoice } from '../families/stacks';
import { findAnyOccupancy, occupancyTableFor } from '../families/occupancy-tables';
import { loadCodeFor } from '../families';
import { otherRefusals, planInput, SEISMIC_ON } from './family-plan-helpers';
import { PSF, MPH } from '../asce7/refs';

const WIND = { enabled: true, basicSpeed: 45, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: true } } as LoadPlanInput['wind'];
const SNOW = { enabled: true, pg: 1, source: 'site', terrain: 'C', exposure: 'partial', thermal: 'normal', category: 'II', roofKind: 'gable', slippery: false } as LoadPlanInput['snow'];

const INPUTS: Record<Exclude<LoadFamilyChoice, 'cirsoc'>, { roof: string; codeInputs: LoadPlanInput['codeInputs'] }> = {
  eurocode: { roof: 'ec-C1', codeInputs: { 'en1991-1-4': { vb0: 26, terrain: 'III' }, 'en1991-1-3': { sk: 1 }, 'en1998-1': { agR: 0.3, groundType: 'C', q: 3.9 } } },
  uk: { roof: 'uk-C11', codeInputs: { 'en1991-1-4-uk': { vbMap: 22, altitude: 150, terrain: 'II' }, 'en1991-1-3-uk': { zone: 3, altitude: 205 } } },
  us: { roof: 'roofAssembly', codeInputs: {
    'asce7-22-wind': { V: 115 * MPH, exposure: 'C' }, 'asce7-22-snow': { pg: 30 * PSF },
    'asce7-22-seismic': { sds: 1.0, sd1: 0.6, s1: 0.5, tl: 8, systemKey: 'steelSMF', periodKey: 'steelMRF' },
  } },
  turkey: { roof: 'tr_roof_terrace_garden', codeInputs: { tbdy2018: { ss: 1.0, s1: 0.3, soil: 'ZC', bks: 3, system: 'A11' }, 'ts498-1997-snow': { zone: 'II', altitudeM: 900 } } },
  brazil: { roof: 'nbr_roofAccess', codeInputs: { 'nbr6123-wind': { v0: 40, category: 'IV' }, 'nbr15421-seismic': { ag: 0.1, site: 'D' } } },
  mexico: { roof: 'ntc_roofFlat', codeInputs: { 'ntc23-wind': { vr: 36, roughness: 'R3' }, 'ntc23-seismic': { zone: 'B', a0: 0.15, c: 0.45, ta: 0.5, tb: 1.5, k: 1, q: 3 } } },
  india: { roof: 'is_roofAccess', codeInputs: { 'is456-basis': { table: 'is800' }, 'is875-3-wind': { city: 'Mumbai', terrain: 3 }, 'is1893-seismic': { town: 'Pune', soil: 'II' } } },
  colombia: { roof: 'nsr_roofGarden', codeInputs: { 'nsr10-wind': { region: 3 }, 'nsr10-hail': { altitudeM: 2600 }, 'nsr10-seismic': { municipality: '11001', soil: 'D' } } },
  pakistan: { roof: 'pk_roofAssembly', codeInputs: { 'bcp2021-wind': { speedRegion: 'coast', exposure: 'C' }, 'bcp2021-seismic': { ss: 0.8, s1: 0.3, siteClass: 'C', systemKey: 'concreteSMF' } } },
  indonesia: { roof: 'id_roofAssembly', codeInputs: { 'sni1727-wind': { V: 40, exposure: 'C' }, 'sni1726-seismic': { ss: 0.8, s1: 0.3, siteClass: 'C', systemKey: 'concreteSMF' } } },
  chile: { roof: 'cl_roofPublic', codeInputs: { 'nch432-wind': { latitudeS: 33.45, altitudeM: 570, exposure: 'B' }, 'nch431-snow': { pg: 0.5 }, 'nch433-seismic': { comuna: 'Valparaíso/Valparaíso', site: 'C' } } },
  vietnam: { roof: 'vn_I1', codeInputs: { 'tcvn2737-wind': { w0: 0.95 }, 'tcvn9386-seismic': { agR: 0.1, groundType: 'C', q: 3 } } },
  bolivia: { roof: 'bo_roofAssembly', codeInputs: { 'nb1225003-wind': { windCity: 'La Paz', exposure: 'B' }, 'nbds2023-seismic': { nbdsTown: 'Cochabamba/Cochabamba', soil: 'S2' } } },
  bangladesh: { roof: 'bd_roofPromenade', codeInputs: { 'bnbc2020-wind': { location: 'Chittagong', exposure: 'B' }, 'bnbc2020-seismic': { location: 'Chittagong', site: 'SC' } } },
  peru: { roof: 'pe_roofGarden', codeInputs: { 'e020-wind': { speedKmh: 90 }, 'e020-snow': { qs: 0.6 }, 'e030-seismic': { zone: 3, soil: 'S1' } } },
  ecuador: { roof: 'nec_roofAssembly', codeInputs: { 'nec15-wind': { speed: 25, exposure: 'B' }, 'nec15-hail': { altitudeM: 2800 }, 'nec15-seismic': { zone: 'V', region: 'sierra', soil: 'D' } } },
};

const FORBIDDEN_KEYS = /^(loads\.cirsoc|loadPlan\.derivation\.(occupancy|patterns|adjacentSpans|reductionPerMember|roofOccupancy|thermalSenses|soil|roofLive|roofWeight|roofWeightUnknown|seismicSnow|verticalSeismic)$)/;

function every(p: ReturnType<typeof buildLoadPlan>): EngineMessage[] {
  return [...p.derivation, ...p.assumptions, ...p.unsupportedKeys, ...p.blockedKeys, ...p.combinations.flatMap((c) => c.notes ?? [])];
}

function familyPlan(family: Exclude<LoadFamilyChoice, 'cirsoc'>, dtUniform: number) {
  const { roof, codeInputs } = INPUTS[family];
  return buildLoadPlan(planInput(family, {
    occupancyKey: loadCodeFor(FAMILY_STACKS[family].loads)!.role === 'loads' ? (loadCodeFor(FAMILY_STACKS[family].loads) as { defaultOccupancy?: string }).defaultOccupancy! : '',
    codeInputs, ...(FAMILY_STACKS[family].wind ? { wind: WIND } : {}), ...(FAMILY_STACKS[family].snow ? { snow: SNOW } : {}), ...(FAMILY_STACKS[family].seismic ? { seismic: SEISMIC_ON(false) } : {}),
    roof: { use: 'occupancy', occupancyKey: roof, dead: 2, slopeDeg: 0 }, partitionLive: 0.8, applyLiveReduction: true, patterns: 'all',
    gravity: { mode: 'panels' }, thermal: { dtUniform, dtGradient: 0 }, combinationSet: 'both',
  }));
}

describe.each(Object.keys(INPUTS) as Array<Exclude<LoadFamilyChoice, 'cirsoc'>>)('%s: only its own codes', (family) => {
  const p = familyPlan(family, family === 'us' || family === 'ecuador' || family === 'mexico' || family === 'india' || family === 'colombia' || family === 'peru' || family === 'bangladesh' || family === 'pakistan' || family === 'chile' || family === 'bolivia' || family === 'vietnam' || family === 'indonesia' ? 0 : 20);
  it('is ready, or refused only for the concentrated roof load ASCE 7-22 asks for and the generator does not place', () => {
    expect(otherRefusals(p)).toEqual([]);
    expect(p.blockedKeys.map((m) => m.key)).toEqual(family === 'us' ? ['loads.asce7.blocked.concentratedRoof'] : []);
  });
  it('no CIRSOC or INPRES ref, message or text', () => {
    expect(p.refs.filter((r) => /^(cirsoc|inpres)/i.test(String(r.regulation)))).toEqual([]);
    const msgs = every(p);
    expect(msgs.map((m) => m.key).filter((k) => FORBIDDEN_KEYS.test(k))).toEqual([]);
    for (const loc of ['en', 'es'] as const) {
      const text = teAllAt(msgs, loc).join('\n');
      expect(text).not.toMatch(/CIRSOC|INPRES/);
      if (family !== 'bolivia') expect(text, 'only Bolivia has a Table 4.1 of its own').not.toMatch(/Tabla 4\.1|Table 4\.1/);
    }
  });
  it('the cases and combinations come from the family', () => {
    const basis = FAMILY_STACKS[family].basis!;
    expect(p.generatedBy).toBe(basis);
    expect(p.combinations.length).toBeGreaterThan(0);
    for (const c of p.combinations) expect(c.origin?.code).toBe(basis);
    expect(p.cases.some((c) => c.type === 'W')).toBe(!!FAMILY_STACKS[family].wind);
    if (FAMILY_STACKS[family].snow) expect(p.cases.some((c) => c.type === 'S')).toBe(true);
    if (FAMILY_STACKS[family].seismic) expect(p.cases.some((c) => c.type === 'E')).toBe(true);
  });
});

describe('us: a temperature action', () => {
  it('withholds the ASCE 7-22 strength set, which does not combine T', () => {
    const p = familyPlan('us', 20);
    expect(otherRefusals(p)).toEqual(['loads.asce7.combo.notCombined']);
    expect(p.combinations).toEqual([]);
  });
});

describe('ecuador: a temperature action', () => {
  it('withholds the NEC-SE-CG strength set, which does not combine T', () => {
    const p = familyPlan('ecuador', 20);
    expect(otherRefusals(p)).toEqual(['loads.nec.combo.notCombined']);
    expect(p.combinations).toEqual([]);
  });
});

describe('india: a temperature action', () => {
  it('withholds the IS strength set, which this version does not combine with T', () => {
    const p = familyPlan('india', 20);
    expect(otherRefusals(p)).toEqual(['loads.is.combo.notCombined']);
    expect(p.combinations).toEqual([]);
  });
});

describe('a family with no code for an action', () => {
  it('refuses the earthquake asked for in the UK rather than generate it by another code', () => {
    const p = buildLoadPlan(planInput('uk', { seismic: SEISMIC_ON(false), codeInputs: INPUTS.uk.codeInputs }));
    expect(otherRefusals(p)).toContain('loadPlan.blocked.seismicRoleUnusable');
    expect([...p.distributed, ...p.nodal, ...p.surface].filter((l) => l.caseType === 'E')).toEqual([]);
    expect(p.refs.filter((r) => /^(cirsoc|inpres)/i.test(String(r.regulation)))).toEqual([]);
  });
});

describe('mexico: a temperature action', () => {
  it('withholds the NTC-Criterios strength set, which this version does not combine with T', () => {
    const p = familyPlan('mexico', 20);
    expect(otherRefusals(p)).toEqual(['loads.ntc.combo.notCombined']);
    expect(p.combinations).toEqual([]);
  });
});

describe('CIRSOC: no other family', () => {
  const p = buildLoadPlan(planInput('cirsoc', { wind: WIND, snow: SNOW, partitionLive: 0.75, applyLiveReduction: true }));
  it('cites CIRSOC alone', () => {
    expect(otherRefusals(p)).toEqual([]);
    expect(p.refs.filter((r) => /EN 19|asce|ts-498|tbdy/i.test(String(r.regulation)))).toEqual([]);
  });
});

describe('the occupancy tables', () => {
  it('no key is in two families\' tables, and each adapter lists its own', () => {
    const ids = ['cirsoc101-2025-loads', 'en1991-1-1', 'en1991-1-1-uk', 'asce7-22-loads', 'ts498-1997-loads'];
    const keys = ids.flatMap((id) => occupancyTableFor(id).map((o) => o.key));
    expect(new Set(keys).size).toBe(keys.length);
    for (const id of ids) for (const o of occupancyTableFor(id)) expect(findAnyOccupancy(o.key)).toBe(o);
    expect(occupancyTableFor('en1991-1-1').every((o) => o.key.startsWith('ec-'))).toBe(true);
  });
});
