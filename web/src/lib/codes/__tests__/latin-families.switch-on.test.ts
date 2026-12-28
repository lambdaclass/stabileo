/**
 * Properties every new family (NEC-15, ABNT NBR, NTC CDMX, NSR-10, NCh, and IS, BNBC, BCP and SNI for their combinations) keeps, whatever the actions present
 * and the size of the frame: combinations that always carry D and every action, seismic and wind
 * cases in equilibrium with what the plan reports, the same plan from the same input, and every
 * message readable in every locale.
 */
import { describe, expect, it } from 'vitest';
import { buildLoadPlan, type LoadPlanInput } from '../../engine/loads/load-plan';
import type { CombinationInputs } from '../cirsoc101/combinations';
import { EngineMessageError, type EngineMessage } from '../message';
import { FAMILY_STACKS } from '../families/stacks';
import { loadCodeFor } from '../families';
import type { CombinationCode } from '../families/load-codes';
import { teAllAt } from '../../i18n/engine-text';
import { frame, planInput, SEISMIC_ON, lateral } from './family-plan-helpers';

type Family = 'ecuador' | 'brazil' | 'mexico' | 'colombia' | 'peru' | 'chile' | 'bolivia' | 'vietnam';
const FAMILIES: readonly Family[] = ['ecuador', 'brazil', 'mexico', 'colombia', 'peru', 'chile', 'bolivia', 'vietnam'];
type Combining = Family | 'india' | 'bangladesh' | 'pakistan' | 'indonesia';
const COMBINING: readonly Combining[] = [...FAMILIES, 'india', 'bangladesh', 'pakistan', 'indonesia'];
const COMBINED: Record<Combining, readonly string[]> = { ecuador: ['L', 'Lr', 'S', 'W', 'E'], brazil: ['L', 'Lr', 'W', 'E', 'T', 'H'], mexico: ['L', 'Lr', 'S', 'W', 'E'], india: ['L', 'Lr', 'W', 'E'], colombia: ['L', 'Lr', 'S', 'R', 'W', 'E'], peru: ['L', 'Lr', 'S', 'R', 'W', 'E'], bangladesh: ['L', 'Lr', 'R', 'W', 'E'], pakistan: ['L', 'Lr', 'S', 'R', 'W', 'E'], indonesia: ['L', 'Lr', 'R', 'W', 'E'], chile: ['L', 'Lr', 'S', 'R', 'W', 'E'], bolivia: ['L', 'Lr', 'S', 'R', 'W', 'E'], vietnam: ['L', 'Lr', 'W', 'E'] };
const REFUSED: Record<Combining, readonly string[]> = { ecuador: ['F', 'H', 'T'], brazil: ['S', 'R'], mexico: ['F', 'H', 'R', 'T'], india: ['S', 'R', 'H', 'F', 'T'], colombia: ['F', 'H', 'T'], peru: ['F', 'H', 'T'], bangladesh: ['F', 'H', 'T', 'S'], pakistan: ['F', 'H', 'T'], indonesia: ['F', 'H', 'T', 'S'], chile: ['F', 'H', 'T'], bolivia: ['F', 'H', 'T'], vietnam: ['S', 'R', 'H', 'F', 'T'] };
const INPUTS: Record<Family, NonNullable<LoadPlanInput['codeInputs']>> = {
  ecuador: { 'nec15-wind': { speed: 30, exposure: 'B' }, 'nec15-seismic': { zone: 'V', region: 'sierra', soil: 'D' } },
  brazil: { 'nbr6123-wind': { v0: 40, category: 'IV' }, 'nbr15421-seismic': { ag: 0.1, site: 'D' } },
  mexico: { 'ntc23-wind': { vr: 36, roughness: 'R3' }, 'ntc23-seismic': { zone: 'B', a0: 0.15, c: 0.45, ta: 0.5, tb: 1.5, k: 0.8, q: 3 } },
  colombia: { 'nsr10-wind': { region: 3, exposure: 'B' }, 'nsr10-seismic': { municipality: '11001', soil: 'D' } },
  peru: { 'e020-wind': { speedKmh: 100 }, 'e030-seismic': { zone: 4, soil: 'S2' } },
  chile: { 'nch432-wind': { latitudeS: 33.45, altitudeM: 570, exposure: 'B', caseSet: 'case1' }, 'nch433-seismic': { comuna: 'Metropolitana de Santiago/Santiago', site: 'D', tx: 0.5, ty: 0.7 } },
  bolivia: { 'nb1225003-wind': { windCity: 'Cochabamba', exposure: 'B', caseSet: 'case1' }, 'nbds2023-seismic': { nbdsTown: 'Cochabamba/Cochabamba', soil: 'S3' } },
  vietnam: { 'tcvn2737-wind': { w0: 0.95 }, 'tcvn9386-seismic': { agR: 0.1, groundType: 'C', q: 3, combine30: false } },
};
const WIND = (x: boolean, y: boolean) => ({ enabled: true, basicSpeed: 30, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x, y } }) as LoadPlanInput['wind'];

const presentOf = (symbols: readonly string[]) => Object.fromEntries(['L', 'Lr', 'S', 'R', 'W', 'E', 'F', 'H'].map((s) => [s, symbols.includes(s)]).concat([['T', symbols.includes('T')]])) as CombinationInputs['present'];
const subsets = <T>(xs: readonly T[]): T[][] => xs.reduce<T[][]>((acc, x) => [...acc, ...acc.map((s) => [...s, x])], [[]]);
const basis = (f: Combining) => loadCodeFor(FAMILY_STACKS[f].basis) as CombinationCode;
const symbolsOf = (label: string) => new Set(label.split(' + ').map((t) => t.split(' ').pop()!));

describe.each(COMBINING)('%s: the combinations', (family) => {
  const input = planInput(family);
  for (const set of subsets(COMBINED[family])) {
    it(`D${set.map((s) => ` + ${s}`).join('')}: D in every combination, every action in some, positive factors, no label twice`, () => {
      const ci = { present: presentOf(set), maxLoKNm2: 2.5 } as CombinationInputs;
      const strength = basis(family).strength(ci, input).combinations;
      const service = basis(family).service(ci, input);
      expect(strength.length).toBeGreaterThan(0);
      for (const c of [...strength, ...service]) {
        expect(c.terms.find((t) => t.symbol === 'D')?.factor ?? 0, c.label).toBeGreaterThan(0);
        for (const t of c.terms) expect(Number.isFinite(t.factor) && t.factor > 0, `${c.label}: ${t.symbol}`).toBe(true);
      }
      for (const s of set) expect(strength.some((c) => c.terms.some((t) => t.symbol === s)), `${s} in no strength combination`).toBe(true);
      for (const list of [strength, service]) expect(new Set(list.map((c) => c.label)).size).toBe(list.length);
      for (const c of strength) expect(symbolsOf(c.label).has('W') && symbolsOf(c.label).has('E'), `${c.label}: wind and earthquake together`).toBe(false);
      for (const c of service) for (const t of c.terms) expect(t.factor, `${c.label} amplifies ${t.symbol}`).toBeLessThanOrEqual(1 + 1e-12);
    });
  }

  it.each(REFUSED[family])('refuses %s with a message of its own', (s) => {
    const ci = { present: presentOf(['L', s]) } as CombinationInputs;
    expect(() => basis(family).strength(ci, input)).toThrow(EngineMessageError);
  });

  it('combinations that do not act may be left out, and the full ones stay', () => {
    const ci = (notActing: boolean) => ({ present: presentOf(['L', 'Lr', 'W']), notActing } as CombinationInputs);
    const all = basis(family).strength(ci(true), input).combinations.map((c) => c.label);
    const full = basis(family).strength(ci(false), input).combinations.map((c) => c.label);
    expect(all.length).toBeGreaterThanOrEqual(full.length);
  });
});

describe.each(FAMILIES)('%s: the plan of a frame', (family) => {
  const plan = (storeys: number, over: Partial<LoadPlanInput> = {}) => buildLoadPlan(planInput(family, {
    model: frame(storeys), codeInputs: INPUTS[family], seismic: SEISMIC_ON(false), wind: WIND(true, true), ...over,
  }));

  it.each([1, 2, 4, 6])('%s storeys: each seismic case adds up to the base shear, in its direction only', (storeys) => {
    const p = plan(storeys);
    expect(p.blockedKeys).toEqual([]);
    const v = p.factors.baseShear!.value;
    const cases = p.cases.map((c, i) => ({ c, i })).filter(({ c }) => c.type === 'E');
    expect(cases).toHaveLength(4);
    for (const { i } of cases) {
      const nodal = p.nodal.filter((n) => n.caseType === 'E' && n.caseIndex === i);
      const fx = nodal.reduce((s, n) => s + n.fx, 0), fy = nodal.reduce((s, n) => s + n.fy, 0);
      expect(Math.max(Math.abs(fx), Math.abs(fy))).toBeCloseTo(v, 6);
      expect(Math.min(Math.abs(fx), Math.abs(fy))).toBeCloseTo(0, 9);
    }
    expect(p.factors.seismicWeight!.value).toBeGreaterThan(0);
  });

  it.each([1, 3, 6])('%s storeys: the two senses of each wind direction are opposite', (storeys) => {
    const p = plan(storeys);
    const wind = p.cases.map((c, i) => ({ c, i })).filter(({ c }) => c.type === 'W');
    // NCh 432 and APNB 1225003 have three pressure cases for each sense; NBR 6123 6.1.4 a centred and two eccentric ones.
    expect(wind).toHaveLength(['chile', 'bolivia', 'brazil'].includes(family) ? 12 : 4);
    for (const axis of ['x', 'y'] as const) {
      const sums = wind.map(({ i }) => lateral(p, i, axis)).sort((a, b) => a - b);
      expect(sums.at(-1)).toBeGreaterThan(0);
      sums.forEach((v, k) => expect(v + sums[sums.length - 1 - k]!).toBeCloseTo(0, 9));
    }
  });

  it('only the directions asked for', () => {
    const xOnly = Object.fromEntries(Object.entries(INPUTS[family]).map(([k, v]) => [k, { ...(v as object), directions: { x: true, y: false } }]));
    const p = plan(3, { codeInputs: xOnly });
    const names = p.cases.map((c) => JSON.stringify(c.nameParams ?? {}));
    expect(names.some((n) => n.includes('Y'))).toBe(false);
  });

  it('the same plan from the same input', () => {
    expect(JSON.stringify(plan(4))).toBe(JSON.stringify(plan(4)));
  });

  it('every message reads as text in every locale, no key left raw', () => {
    const p = plan(3);
    const messages: EngineMessage[] = [...p.derivation, ...p.assumptions, ...p.unsupportedKeys, ...p.blockedKeys, ...p.combinations.flatMap((c) => c.notes ?? [])];
    for (const locale of ['en', 'es', 'pt', 'de', 'fr', 'hu', 'id', 'it', 'ja', 'ko', 'nl', 'pl', 'ru', 'tr', 'vi', 'zh']) {
      const text = teAllAt(messages, locale).join('\n');
      expect(text, locale).not.toMatch(/\bloads\.(nec|nbr|ntc|nsr|cl|bo|vn)\.|\{[a-zA-Z]+\}/);
    }
  });
});

describe('the base shear grows with the hazard', () => {
  const shear = (family: Family, codeInputs: NonNullable<LoadPlanInput['codeInputs']>) =>
    buildLoadPlan(planInput(family, { codeInputs, seismic: SEISMIC_ON(false) })).factors.baseShear!.value;
  it('NBR 15421: with ag', () => {
    const v = [0.05, 0.08, 0.1, 0.12, 0.15].map((ag) => shear('brazil', { 'nbr15421-seismic': { ag, site: 'D' } }));
    for (let i = 1; i < v.length; i++) expect(v[i]!).toBeGreaterThan(v[i - 1]!);
  });
  it('NSR-10: with Aa and Av, and less with R', () => {
    const v = [0.05, 0.1, 0.2, 0.3, 0.4].map((a) => shear('colombia', { 'nsr10-seismic': { aa: a, av: a, soil: 'C' } }));
    for (let i = 1; i < v.length; i++) expect(v[i]!).toBeGreaterThan(v[i - 1]!);
    expect(shear('colombia', { 'nsr10-seismic': { aa: 0.25, av: 0.25, system: 'dualRcDES' } })).toBeLessThan(shear('colombia', { 'nsr10-seismic': { aa: 0.25, av: 0.25, system: 'rcFrameDES' } }));
  });
  it('NTC-Sismo: with c, and less with Q', () => {
    const at = (c: number, q: number) => shear('mexico', { 'ntc23-seismic': { zone: 'B', c, k: 1, q } });
    expect(at(0.6, 3)).toBeGreaterThan(at(0.45, 3));
    expect(at(0.45, 4)).toBeLessThan(at(0.45, 2));
  });
});

describe('the live load reduction through the plan', () => {
  const derivationKeys = (family: Family, over: Partial<LoadPlanInput>) =>
    buildLoadPlan(planInput(family, { applyLiveReduction: true, ...over })).derivation.map((m) => m.key);

  it('NBR 6120 Tabela 19: a column under five floors of offices takes αn = 0.6; a beam is not reduced', () => {
    expect(derivationKeys('brazil', { reductionElementKind: 'interiorColumn', floorsSupported: 5 })).toContain('loads.nbr.reduction.alphaN');
    expect(derivationKeys('brazil', { reductionElementKind: 'interiorBeam', floorsSupported: 5 })).toContain('loads.nbr.reduction.columnsOnly');
    expect(derivationKeys('brazil', { occupancyKey: 'nbr_storage', reductionElementKind: 'interiorColumn', floorsSupported: 5 })).toContain('loads.nbr.reduction.notPermitted');
  });

  it('NTC Tabla 6.1.2.2 note [1]: dwellings above 36 m² of tributary area, reported and not applied; classrooms never', () => {
    expect(derivationKeys('mexico', { occupancyKey: 'ntc_dwelling', tributaryWidth: 8 })).toContain('loads.ntc.reduction.kept');
    expect(derivationKeys('mexico', { occupancyKey: 'ntc_classroom', tributaryWidth: 8 })).toContain('loads.ntc.reduction.none');
  });

  it('NSR-10 B.4.5.1: offices from Ai = 35 m², on columns of four panels', () => {
    const keys = derivationKeys('colombia', { reductionElementKind: 'interiorColumn', floorsSupported: 3, tributaryWidth: 8 });
    expect(keys.some((k) => k.startsWith('loads.nsr.reduction.applied'))).toBe(true);
  });

  it('NEC-SE-CG §3.2.2: offices from KLL·AT = 35 m²', () => {
    const keys = derivationKeys('ecuador', { reductionElementKind: 'interiorColumn', floorsSupported: 3, tributaryWidth: 8 });
    expect(keys.some((k) => k.startsWith('loads.nec.reduction.applied'))).toBe(true);
  });
});

describe('a saved input outside its lists is refused, never planned with NaN', () => {
  const plan = (family: Family, codeInputs: NonNullable<LoadPlanInput['codeInputs']>) =>
    buildLoadPlan(planInput(family, { codeInputs, seismic: SEISMIC_ON(false), wind: WIND(true, true) }));
  const finite = (p: ReturnType<typeof plan>) => [...p.nodal.flatMap((n) => [n.fx, n.fy, n.fz]), ...p.combinations.flatMap((c) => c.terms.map((t) => t.factor))].every(Number.isFinite);
  it.each([
    ['ecuador', { ...INPUTS.ecuador, 'nec15-seismic': { zone: 'VII', region: 'sierra', soil: 'D' } }],
    ['ecuador', { ...INPUTS.ecuador, 'nec15-seismic': { zone: 'V', region: 'sierra', soil: 'G' } }],
    ['ecuador', { ...INPUTS.ecuador, 'nec15-wind': { speed: 30, exposure: 'D' } }],
    ['brazil', { ...INPUTS.brazil, 'nbr15421-seismic': { ag: 0.1, site: 'G' } }],
    ['brazil', { ...INPUTS.brazil, 'nbr15421-seismic': { ag: 0.1, use: 'IV' } }],
    ['brazil', { ...INPUTS.brazil, 'nbr15421-seismic': { ag: 0.1, structure: 'timber' } }],
    ['brazil', { ...INPUTS.brazil, 'nbr6123-wind': { v0: 40, category: 'VI' } }],
    ['brazil', { ...INPUTS.brazil, 'nbr6123-wind': { v0: 40, group: 9 } }],
    ['brazil', { ...INPUTS.brazil, 'nbr8681-basis': { table: 'aci' } }],
    ['mexico', { ...INPUTS.mexico, 'ntc23-wind': { vr: 36, roughness: 'R9' } }],
    ['mexico', { ...INPUTS.mexico, 'ntc23-wind': { vr: 36, topography: 'T9' } }],
    ['mexico', { ...INPUTS.mexico, 'ntc23-seismic': { ...INPUTS.mexico['ntc23-seismic'] as object, q: 0 } }],
    ['mexico', { ...INPUTS.mexico, 'ntc23-seismic': { ...INPUTS.mexico['ntc23-seismic'] as object, k1: 2 } }],
    ['mexico', { ...INPUTS.mexico, 'ntc23-seismic': { ...INPUTS.mexico['ntc23-seismic'] as object, zone: 'D' } }],
    ['mexico', { ...INPUTS.mexico, 'ntc23-basis': { group: 'C' } }],
    ['colombia', { ...INPUTS.colombia, 'nsr10-seismic': { municipality: '11001', soil: 'G' } }],
    ['colombia', { ...INPUTS.colombia, 'nsr10-seismic': { municipality: '11001', structure: 'timber' } }],
    ['colombia', { ...INPUTS.colombia, 'nsr10-wind': { region: 7 } }],
    ['colombia', { ...INPUTS.colombia, 'nsr10-wind': { region: 3, exposure: 'A' } }],
    ['colombia', { ...INPUTS.colombia, 'nsr10-basis': { group: 'V' } }],
    ['peru', { ...INPUTS.peru, 'e030-seismic': { zone: 4, soil: 'S9' } }],
    ['peru', { ...INPUTS.peru, 'e030-seismic': { zone: 5, soil: 'S2' } }],
    ['peru', { ...INPUTS.peru, 'e030-seismic': { zone: 4, structure: 'timber' } }],
    ['peru', { ...INPUTS.peru, 'e020-wind': { speedKmh: 100, type: 3 } }],
    ['peru', { ...INPUTS.peru, 'e060-basis': { category: 'D' } }],
  ] as Array<[Family, NonNullable<LoadPlanInput['codeInputs']>]>)('%s %j', (family, codeInputs) => {
    const p = plan(family, codeInputs);
    expect(p.blockedKeys.map((m) => m.key)).toContain('loadPlan.blocked.invalidCodeInput');
    expect(finite(p)).toBe(true);
  });
});
