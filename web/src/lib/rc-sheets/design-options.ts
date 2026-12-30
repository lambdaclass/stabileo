/**
 * The definitions taken before design that the reinforcement sheets read, kept with the project's
 * design data (`ProjectDesignData.designOptions`, and `columnEndZones` beside it): how the beams
 * take torsion, their moments at the support faces, the slab as their flange, bent-up bars in beams
 * and in slabs, round columns in spirals, denser ties at column ends and chapter 18. Projects that kept them under
 * `rcSheets` read them from there until they are stated anew.
 */
import { ntcClause } from './ec2/ntc-clauses';
import { BNBC_SET, DS60_SET, E060_SET, NSR10_SET, NTC23_SET, SNI2847_SET, aci08SetOf } from './aci318-08/basis';
import type { SheetCode, TorsionMode } from './types';
import { CRITERION, readCriteria, type CriteriaValues } from './criteria';

export type DeflectionSupport = 'none' | 'nonFragile' | 'fragile';
export const DEFLECTION_SUPPORTS: readonly DeflectionSupport[] = ['none', 'nonFragile', 'fragile'];
export type LoadMonths = 3 | 6 | 12 | 60;
export const LOAD_MONTHS: readonly LoadMonths[] = [3, 6, 12, 60];

/** What the design data say of deflections: what the members carry, how long the sustained load lasts, its share of the live load, the creep coefficient (EN 1992) and whether to calculate even where the depth spares it. */
export interface DeflectionSettings {
  supports?: DeflectionSupport;
  flatRoofGroups?: number[];
  months?: LoadMonths;
  /** Share of the live load that is sustained, 0 to 1. */
  sustained?: number;
  /** φ(∞, t0) of EN 1992-1-1 §3.1.4. */
  creep?: number;
  always?: true;
}

export type DesignOptionFlag = 'faces' | 'flange' | 'bentBars' | 'slabBentBars' | 'spiral' | 'seismic';
export const DESIGN_OPTION_FLAGS: readonly DesignOptionFlag[] = ['faces', 'flange', 'bentBars', 'slabBentBars', 'spiral', 'seismic'];

/**
 * What a row with no arrangement for its section and concrete may be offered: a stronger concrete
 * (`raiseFc` false: never), up to `fcMax` MPa, among `fcClasses` (the code's classes when absent).
 */
export interface AlternativeOptions { raiseFc?: false; fcMax?: number; fcClasses?: number[] }

/** The classes an alternative may take after one is ticked or unticked: null for all of them; unchanged (`refused`) where the last one would go. */
export function acceptedClassesAfter(all: readonly number[], accepted: readonly number[] | undefined, fc: number, on: boolean): { refused: true } | { refused: false; fcClasses: number[] | null } {
  const has = (x: number) => !accepted?.length || accepted.some((y) => Math.abs(y - x) < 0.05);
  const now = all.filter((k) => (Math.abs(k - fc) < 0.05 ? on : has(k)));
  if (!now.length) return { refused: true };
  return { refused: false, fcClasses: now.length === all.length ? null : now };
}

/** Each flag on when true; torsion by equilibrium when absent; the deflection settings at their defaults when absent (`deflection.ts`); the Stabileo criteria the project states (`criteria.ts`). */
/** `flangeBeams`: with the flange on, the beams (their physical groups) that take it; absent, every beam. */
export type DesignOptions = { torsion?: TorsionMode; deflection?: DeflectionSettings; alternatives?: AlternativeOptions; criteria?: CriteriaValues; flangeBeams?: number[] } & Partial<Record<DesignOptionFlag, true>>;

export type DesignOptionKey = DesignOptionFlag | 'torsion' | 'endZones' | 'minTieSpacing' | 'deflection' | 'creep' | 'months' | 'aggregate' | 'alternatives';

/** The deflection settings a stored shape states, each kept only when valid; undefined when none is. */
export function readDeflectionSettings(x: unknown): DeflectionSettings | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const o = x as Record<string, unknown>;
  const num = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const out: DeflectionSettings = {
    ...(Array.isArray(o.flatRoofGroups) && o.flatRoofGroups.length && o.flatRoofGroups.every(id => Number.isSafeInteger(id) && id > 0)
      ? { flatRoofGroups: [...new Set<number>(o.flatRoofGroups)] } : {}),
    ...(DEFLECTION_SUPPORTS.includes(o.supports as never) ? { supports: o.supports as DeflectionSettings['supports'] } : {}),
    ...(LOAD_MONTHS.includes(o.months as never) ? { months: o.months as DeflectionSettings['months'] } : {}),
    ...(num(o.sustained, 0, 1) ? { sustained: o.sustained as number } : {}),
    ...(num(o.creep, 0, 6) ? { creep: o.creep as number } : {}),
    ...(o.always === true ? { always: true as const } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

const flagsOf = (o: Record<string, unknown>, torsion: (x: unknown) => boolean): DesignOptions => ({
  ...(torsion(o.torsion) ? { torsion: o.torsion as TorsionMode } : {}),
  ...Object.fromEntries(DESIGN_OPTION_FLAGS.filter((k) => o[k] === true).map((k) => [k, true])),
  ...((d) => (d ? { deflection: d } : {}))(readDeflectionSettings(o.deflection)),
  ...((a) => (a ? { alternatives: a } : {}))(alternativesOf(o.alternatives)),
  ...((c) => (c ? { criteria: c } : {}))(readCriteria(o.criteria)),
  ...(Array.isArray(o.flangeBeams) ? { flangeBeams: [...new Set(o.flangeBeams.filter((x): x is number => Number.isInteger(x) && (x as number) > 0))] } : {}),
});

const strength = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 10 && x <= 120;

function alternativesOf(raw: unknown): AlternativeOptions | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const classes = Array.isArray(o.fcClasses) ? [...new Set(o.fcClasses.filter(strength))].sort((p, q) => p - q) : [];
  const out: AlternativeOptions = {
    ...(o.raiseFc === false ? { raiseFc: false as const } : {}),
    ...(strength(o.fcMax) ? { fcMax: o.fcMax } : {}),
    ...(classes.length ? { fcClasses: classes } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

/** The options a stored shape states: its own `designOptions`, else those an older project kept under `rcSheets`; undefined when none. */
export function migrateDesignOptions(own: unknown, legacy: unknown): DesignOptions | undefined {
  const out = own && typeof own === 'object'
    ? flagsOf(own as Record<string, unknown>, (x) => x === 'equilibrium' || x === 'compatibility')
    : legacy && typeof legacy === 'object' ? flagsOf(legacy as Record<string, unknown>, (x) => x === 'compatibility') : {};
  return Object.keys(out).length ? out : undefined;
}

type Family = 'aci' | 'cirsoc' | 'ec2' | 'ts500' | 'is456' | 'nbr6118' | 'tcvn5574' | 'nsr10' | 'ds60' | 'e060' | 'ntc23' | 'bnbc' | 'sni2847';
const familyOf = (code: SheetCode): Family => aci08SetOf(code)?.id ?? (code === 'cirsoc201-2025' ? 'cirsoc' : code === 'aci318-19' ? 'aci' : code === 'ts500-2000' ? 'ts500' : code === 'is456-2000' ? 'is456' : code === 'nbr6118-2023' ? 'nbr6118' : code === 'tcvn5574-2018' ? 'tcvn5574' : 'ec2');

const aci08 = (clauses: string) => ({ nsr10: NSR10_SET.ref(clauses), ds60: DS60_SET.ref(clauses), e060: E060_SET.ref(clauses), ntc23: NTC23_SET.ref(clauses), bnbc: BNBC_SET.ref(clauses), sni2847: SNI2847_SET.ref(clauses) });
const both = (key: string) => ({ nsr10: key, ds60: key, e060: key, ntc23: key, bnbc: key, sni2847: key });

/** The clause an option applies under each code, empty where the code has none of its own; `off`, the i18n key of why it does not apply there. */
const RULES: Record<DesignOptionKey, Partial<Record<Family, string>> & { off?: Partial<Record<Family, string>> }> = {
  torsion: { cirsoc: '§22.7.3', aci: '§22.7.3', ec2: '6.3.1(2)', ts500: '8.2', is456: '41.1', nbr6118: '17.5.1.2', tcvn5574: '8.1.4', ...aci08('11.5.2.2') },
  faces: { cirsoc: '§9.4.3.2', aci: '§9.4.3.2', ec2: '5.3.2.2(3), 6.2.1(8)', is456: '22.6.2', ...aci08('8.9.2, 11.1.3.1') },
  flange: { cirsoc: 'Tabla 6.3.2.1', aci: 'Table 6.3.2.1', ec2: '5.3.2.1', is456: '23.1.2', ...aci08('8.12') },
  bentBars: { cirsoc: `§9.7.3; ${CRITERION}`, aci: '§9.7.3', ec2: '9.2.1.3', is456: '26.2.3', ...aci08('12.10') },
  slabBentBars: { cirsoc: `§8.7.4; ${CRITERION}`, aci: '§8.7.4', ec2: '9.3.1.2', ...aci08('13.3.8') },
  spiral: { cirsoc: '§25.7.3', aci: '§25.7.3', ec2: `9.5.3; ${CRITERION}`, ts500: '7.4.1', is456: '26.5.3.2(d), 39.4', nbr6118: `18.4.3; ${CRITERION}`, tcvn5574: `10.3.4; ${CRITERION}`, ...aci08('7.10.4') },
  endZones: { cirsoc: '§25.7.2.1', aci: '§25.7.2.1', ts500: '7.4.1', is456: '26.5.3.2', nbr6118: '18.4.3', tcvn5574: '10.3.4', ...aci08('7.10.5'), off: { ec2: 'designData.opt.off.endZonesEc2' } },
  seismic: { cirsoc: 'Cap. 18', aci: 'Chapter 18', e060: 'Cap. 21', off: { ec2: 'designData.opt.off.seismic', ts500: 'designData.opt.off.seismic', is456: 'designData.opt.off.seismic', nbr6118: 'designData.opt.off.seismic', tcvn5574: 'designData.opt.off.seismic', nsr10: 'designData.opt.off.seismic08', ds60: 'designData.opt.off.seismic08' } },
  minTieSpacing: { cirsoc: '§25.7.2.1(a)', aci: '§25.7.2.1(a)', ec2: '8.2(2)', ts500: '7.4.1', is456: '26.3.2', nbr6118: '18.4.2.2', tcvn5574: '10.3.2', ...aci08('7.10.5') },
  deflection: { cirsoc: '§24.2, Tabla 24.2.2, Tabla 24.2.4.1.3', aci: '§24.2, Table 24.2.2, Table 24.2.4.1.3', ec2: '7.4.1, 7.4.3', ts500: '13.2.1, 13.2.4', is456: '23.2, Annex C', nbr6118: '13.3, 17.3.2', tcvn5574: '8.2.3', ...aci08('9.5, Tabla 9.5(b)') },
  months: { cirsoc: 'Tabla 24.2.4.1.3', aci: 'Table 24.2.4.1.3', ts500: 'Çizelge 13.2', ...aci08('9.5.2.5'), off: { ec2: 'designData.opt.off.months', is456: 'designData.opt.off.months', nbr6118: 'designData.opt.off.longTermNbr6118', tcvn5574: 'designData.opt.off.months' } },
  creep: { ec2: '3.1.4, 7.4.3(5)', is456: '6.2.5.1, C-4', tcvn5574: '6.1.4', off: { cirsoc: 'designData.opt.off.creep', aci: 'designData.opt.off.creep', ts500: 'designData.opt.off.creep', nbr6118: 'designData.opt.off.longTermNbr6118', ...both('designData.opt.off.creep') } },
  aggregate: { cirsoc: '§25.2.1, §25.2.3', aci: '§25.2.1, §25.2.3', ec2: '8.2(2)', is456: '26.3.2', nbr6118: '18.4.2.2', ts500: '7.4.1, 9.5.2', tcvn5574: '10.3.2', ...aci08('3.3.2, 7.6') },
  alternatives: { cirsoc: `§19.2; ${CRITERION}`, aci: '§19.2', ec2: 'Table 3.1', ts500: 'Table 3.1', is456: 'Table 2', nbr6118: '8.2.1', tcvn5574: '6.1.2', ...aci08('5.1') },
};

/** Where a code read by EN 1992-1-1's rules has a clause of its own for an option. */
const OWN_CLAUSE: Partial<Record<SheetCode, Partial<Record<DesignOptionKey, string>>>> = {
  'ce2021-concrete': { alternatives: 'Tabla A19.3.1' },
  'ntc2018-concrete': { alternatives: 'Tab. 4.1.I', endZones: '4.1.6.1.2' },
};

const CODE_NAME: Record<SheetCode, string> = { 'cirsoc201-2025': 'CIRSOC 201-2025', 'aci318-19': 'ACI 318-19', 'en1992-1-1': 'EN 1992-1-1', 'ce2021-concrete': 'Código Estructural A19', 'ntc2018-concrete': 'NTC 2018', 'bs-en1992-1-1': 'BS EN 1992-1-1', 'ts500-2000': 'TS 500', 'is456-2000': 'IS 456', 'nbr6118-2023': 'NBR 6118', 'tcvn5574-2018': 'TCVN 5574', 'nsr10-c-2010': 'NSR-10', 'ds60-2011': 'DS 60', 'e060-2009': 'E.060', 'ntc-concreto-2023': 'NTC-Concreto', 'bnbc2020-concrete': 'BNBC 2020', 'sni2847-2019': 'SNI 2847' };

/** What an option applies under the active code: its clause, with the code's name; and, where it does not apply, the i18n key of why. */
export function optionRule(key: DesignOptionKey, code: SheetCode): { clause: string; off?: string } {
  const f = familyOf(code), r = RULES[key], own = OWN_CLAUSE[code]?.[key], clause = own ?? r[f];
  const off = own ? undefined : r.off?.[f];
  const cited = clause && code === 'ntc2018-concrete' ? ntcClause(clause) : clause;
  const name = cited?.startsWith('EN ') ? '' : CODE_NAME[code];
  return { clause: [name, cited].filter(Boolean).join(' '), ...(off ? { off } : {}) };
}
