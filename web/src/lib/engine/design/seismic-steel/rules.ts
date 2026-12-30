/**
 * INPRES-CIRSOC 103 Parte IV (2005), steel members of the seismic system. Lengths and section
 * properties in m, stresses in MPa, forces in kN, moments in kN·m.
 */
import type { CheckRow } from '../../../design-contract';
import type { EngineMessage } from '../../../codes/message';
import { statusOfRatio } from '../../../design-contract/status';
import type { SteelSeismicSystem } from '../../../model/steel-seismic';

export const PART_IV = { code: 'inpres-cirsoc-103-iv', edition: '2005' } as const;
const E = 200000;
const PHI_B = 0.9;
const PHI_PANEL = 0.75;
/** Mild grades of IRAM-IAS U500-503 (F-18 to F-26) in Tabla 3.1; the grades above read F-36's factor. */
const MILD_FY = 260;
const FY_MAX = 350;
const YIELD_RATIO_MAX = 0.85;

export interface SeismicSection {
  shape: string;
  h: number; b: number; tw: number; tf: number;
  A: number; rStrong: number; rWeak: number;
  Zstrong: number; Zweak: number;
  builtUp?: boolean;
}

export type SeismicCheckKind = 'steel' | 'flange' | 'web' | 'wall' | 'leg' | 'slenderness' | 'chevron' | 'lateralBracing' | 'strongColumn'
  | 'columnCompression' | 'columnTension' | 'panelZone' | 'panelThickness' | 'beamAtBraces' | 'kBracing' | 'special' | 'shape';

export const n = (x: number, d = 1): string => (Number.isFinite(x) ? x.toFixed(d) : '∞');
export const msg = (key: string, params: Record<string, string | EngineMessage> = {}): EngineMessage => ({ key: `ic103iv.${key}`, params });

export function seismicRow(kind: SeismicCheckKind, clause: string, formula: string, demand: number, capacity: number, unit: string, steps: EngineMessage[], extra: Partial<CheckRow> = {}): CheckRow {
  const ratio = capacity > 0 ? demand / capacity : Infinity;
  const [left, right] = formula.split('≤').map((s) => s.trim());
  return {
    ...PART_IV, clause, title: `Seismic: ${kind}`, titleKey: `ic103iv.check.${kind}`, formula,
    inputs: [{ symbol: left!, value: demand, unit }, { symbol: right ?? '', value: capacity, unit }],
    demand, capacity, unit, ratio, status: statusOfRatio(ratio), derivationMessages: steps, ...extra,
  };
}

/** A requirement the sheet states without settling it: the member stays incomplete, with its reason. */
export const openRow = (kind: SeismicCheckKind, clause: string, reason: EngineMessage, steps: EngineMessage[] = []): CheckRow => ({
  ...PART_IV, clause, title: `Seismic: ${kind}`, titleKey: `ic103iv.check.${kind}`, inputs: [], ratio: null, status: 'notVerified', derivationMessages: [...steps, reason],
});

/** Ω0: Tabla 5.1; a dual system takes the 2.5 of Tabla 5.1 of Parte I (2018), above the 2 Parte IV prints. */
export const overstrength = (s: SteelSeismicSystem): number => (s.moment && s.braced ? 2.5 : s.moment ? 3 : 2);

/** Ry, Tabla 3.1. */
export function expectedYield(s: Pick<SeismicSection, 'shape' | 'builtUp'>, fy: number): number {
  if (s.shape === 'CHS') return 1.4;
  if (s.shape === 'RHS' || s.shape === 'box') return 1.3;
  if (s.builtUp) return 1.1;
  return fy <= MILD_FY ? 1.5 : 1.3;
}

/** 3.1: the yield strength of what is expected to yield, and its ratio to the ultimate one. */
export function steelRow(fy: number, fu: number): CheckRow {
  const byYield = fy / FY_MAX, byRatio = fu > 0 ? fy / fu / YIELD_RATIO_MAX : 0;
  const steps = [msg('steel', { fy: n(fy, 0), max: String(FY_MAX) }), msg('steelRatio', { r: n(fy / fu, 2) })];
  return byRatio > byYield ? seismicRow('steel', '3.1', 'Fy/Fu ≤ 0.85', (100 * fy) / fu, 100 * YIELD_RATIO_MAX, '%', steps) : seismicRow('steel', '3.1', 'Fy ≤ 350 MPa', fy, FY_MAX, 'MPa', steps);
}

/** Webs in Tabla 9.1, over √Fy, for P/(φb·Py). */
export function webLimit(p: number, fy: number): number {
  return (p <= 0.125 ? 1365 * (1 - 1.54 * p) : Math.max(502 * (2.33 - p), 664)) / Math.sqrt(fy);
}

export const flangeLimit = (fy: number, strict: boolean): number => (strict ? 136 / Math.sqrt(fy) : 0.38 * Math.sqrt(E / fy));

/** The printed 758/√Fy of Tabla 9.1 is above the λp of CIRSOC 301 the same members must also meet. */
export const tubeLimit = (fy: number): number => Math.min(758 / Math.sqrt(fy), 1.12 * Math.sqrt(E / fy));

/**
 * Width to thickness: Tabla 9.1 (`strict`), or CIRSOC 301's λp on the flanges. A beam's web reads
 * λp in bending; the web of a column or a brace, Tabla 9.1 under `Pu`.
 */
export function widthRows(s: SeismicSection, fy: number, o: { member: 'beam' | 'column' | 'brace'; strict: boolean; Pu: number; clause: string }): CheckRow[] {
  const row = (kind: 'flange' | 'web' | 'wall' | 'leg', value: number, limit: number, table: string, extra: EngineMessage[] = []) =>
    seismicRow(kind, o.clause, 'λ ≤ λp', value, limit, '', [msg('width', { value: n(value), limit: n(limit), table }), ...extra]);
  if (['I', 'H', 'U'].includes(s.shape)) {
    const flange = (s.shape === 'U' ? s.b : s.b / 2) / s.tf, web = (s.h - 2 * s.tf) / s.tw;
    const p = o.Pu / (PHI_B * fy * s.A * 1000);
    return [
      row('flange', flange, flangeLimit(fy, o.strict), o.strict ? 'Tabla 9.1' : 'CIRSOC 301 Tabla B.4.1b'),
      o.member === 'beam' ? row('web', web, 3.76 * Math.sqrt(E / fy), 'CIRSOC 301 Tabla B.4.1b') : row('web', web, webLimit(p, fy), 'Tabla 9.1', [msg('webAxial', { p: n(p, 3) })]),
    ];
  }
  if (s.shape === 'CHS') return [row('wall', s.h / s.tw, 8964 / fy, 'Tabla 9.1')];
  if (s.shape === 'RHS' || s.shape === 'box') return [row('wall', (Math.max(s.h, s.b) - 3 * Math.min(s.tw, s.tf)) / Math.min(s.tw, s.tf), tubeLimit(fy), 'Tabla 9.1, CIRSOC 301 Tabla B.4.1b')];
  if (s.shape === 'L' || s.shape === 'invL') return [row('leg', Math.max(s.h, s.b) / Math.min(s.tw, s.tf), 136 / Math.sqrt(fy), '13.2.d')];
  return [openRow('shape', o.clause, msg('reason.shape'))];
}

/** 13.2.a and 14.2. */
export function braceSlenderness(klr: number, fy: number, chevron: boolean): CheckRow {
  const limit = (chevron ? 1890 : 2626) / Math.sqrt(fy);
  return seismicRow(chevron ? 'chevron' : 'slenderness', chevron ? '14.2' : '13.2.a', chevron ? 'KL/r ≤ 1890/√Fy' : 'KL/r ≤ 2626/√Fy', klr, limit, '', [msg('klr', { klr: n(klr), limit: n(limit) })]);
}

/** 9.7 and 10.7: the distance between lateral supports of a beam's flanges. */
export function beamBracing(Lb: number, rWeak: number, fy: number, special: boolean): CheckRow {
  const limit = ((special ? 17500 : 25200) * rWeak) / fy;
  return seismicRow('lateralBracing', special ? '9.7' : '10.7', `Lb ≤ ${special ? 17500 : 25200}·ry/Fy`, Lb, limit, 'm', [msg('lateral', { Lb: n(Lb, 2), ry: n(rWeak * 1000), limit: n(limit, 2) })]);
}

export interface JointBeam { id: number; section: SeismicSection; fy: number; /** Between column axes, m. */ span: number; farEndRigid: boolean; gravityShear: number; /** The part of its plane along the column axis read, 0 to 1. */ cos: number }
export interface JointColumn { Z: number; A: number; fy: number; Puc: number }

/** 9.5: what a beam brings to the column's axis (9-5), its hinges half its depth off the column's faces. */
export function beamJointMoment(b: JointBeam, columnDepth: number): { Mpr: number; V: number; Mv: number } {
  const Mpr = 1.1 * expectedYield(b.section, b.fy) * b.fy * b.section.Zstrong * 1000;
  const offset = columnDepth / 2 + b.section.h / 2;
  const between = Math.max(b.span - (b.farEndRigid ? 2 : 1) * offset, 0.1);
  const V = ((b.farEndRigid ? 2 : 1) * Mpr) / between + b.gravityShear;
  return { Mpr, V, Mv: V * offset };
}

/** (9-4) */
export const columnJointMoment = (c: JointColumn): number => Math.max(0, c.Z * (c.fy - c.Puc / (c.A * 1000)) * 1000);

export function strongColumn(columns: readonly JointColumn[], beams: readonly JointBeam[], columnDepth: number, joint: string): { row: CheckRow; ratio: number } {
  const steps: EngineMessage[] = [msg('joint', { joint })];
  let Mc = 0, Mb = 0;
  for (const c of columns) {
    const m = columnJointMoment(c);
    Mc += m;
    steps.push(msg('columnMoment', { Z: n(c.Z * 1e6, 0), fy: n(c.fy, 0), P: n(c.Puc), M: n(m) }));
  }
  for (const b of beams) {
    const m = beamJointMoment(b, columnDepth);
    Mb += (m.Mpr + m.Mv) * b.cos;
    steps.push(msg('beamMoment', { id: String(b.id), ry: n(expectedYield(b.section, b.fy)), Mpr: n(m.Mpr), V: n(m.V), Mv: n(m.Mv), M: n((m.Mpr + m.Mv) * b.cos) }));
  }
  steps.push(msg('jointRatio', { r: n(Mc / Mb, 2) }));
  const row = seismicRow('strongColumn', '9.5', 'ΣM*pb ≤ ΣM*pc', Mb, Mc, 'kN·m', steps);
  return { row, ratio: Mc / Mb };
}

/** 9.3 with the column's web alone; short of it, the panel thickness and the doubler plates it asks for. */
export function panelZone(c: SeismicSection, fy: number, Pu: number, beams: readonly JointBeam[], joint: string): CheckRow[] {
  const steps: EngineMessage[] = [msg('joint', { joint })];
  if (Pu > 0.75 * fy * c.A * 1000) return [openRow('panelZone', '9.3.2', msg('reason.panelAxial'), steps)];
  const Ru = beams.reduce((sum, b) => sum + (0.8 * expectedYield(b.section, b.fy) * b.fy * b.section.Zstrong * 1000) / (b.section.h - b.section.tf), 0);
  const db = Math.max(...beams.map((b) => b.section.h));
  const flanges = (3 * c.b * c.tf ** 2) / db;
  const Rv = PHI_PANEL * 0.6 * fy * (c.h * c.tw + flanges) * 1000;
  const dz = Math.max(...beams.map((b) => b.section.h - 2 * b.section.tf)), wz = c.h - 2 * c.tf;
  const thin = (dz + wz) / 90;
  const shear = seismicRow('panelZone', '9.3.2', 'Ru ≤ φv·Rv', Ru, Rv, 'kN', [...steps, msg('panelShear', { Ru: n(Ru), Rv: n(Rv), t: n(c.tw * 1000) })]);
  const buckling = seismicRow('panelThickness', '9.3.3', '(dz + wz)/90 ≤ t', thin * 1000, c.tw * 1000, 'mm', [...steps, msg('panelThickness', { dz: n(dz * 1000, 0), wz: n(wz * 1000, 0), t: n(thin * 1000) })]);
  const need = Math.max((Ru / (PHI_PANEL * 0.6 * fy * 1000) - flanges) / c.h, thin);
  return [shear, buckling].map((r) => (r.status !== 'fail' ? r
    : { ...r, ratio: null, status: 'notVerified' as const, derivationMessages: [...(r.derivationMessages ?? []), msg('reason.panelPlates', { t: n(need * 1000), have: n(c.tw * 1000) })] }));
}

/** 8.2: the axial strength a column needs under the special combinations once Pu/(φPn) passes 0.40. */
export function columnAxialRows(o: { Pu: number; phiPn: number; fy: number; A: number; compression: number; tension: number; combo: { compression: string; tension: string }; omega: number }): CheckRow[] {
  if (!(o.phiPn > 0) || o.Pu / o.phiPn <= 0.4) return [];
  const steps = [msg('axialTrigger', { r: n(o.Pu / o.phiPn, 2) }), msg('axialOmega', { omega: n(o.omega) })];
  const out = [seismicRow('columnCompression', '8.2.a', 'Pu ≤ φc·Pn', o.compression, o.phiPn, 'kN', steps, { combination: o.combo.compression })];
  if (o.tension > 0) out.push(seismicRow('columnTension', '8.2.b', 'Tu ≤ φt·Fy·Ag', o.tension, PHI_B * o.fy * o.A * 1000, 'kN', [...steps, msg('axialSplice')], { combination: o.combo.tension }));
  return out;
}
