/**
 * Load-bearing masonry walls by the Peruvian Norma E.070 «Albañilería»: confined masonry (7.2, 8.6)
 * and reinforced masonry (7.3, 8.7), a wall in one storey at a time.
 *
 * The code designs with two earthquakes: the severe one, E.030 with R = 3, and the moderate one, half
 * of it (8.1). `ve` and `me` are the elastic analysis' forces under the moderate one. Lengths are in m,
 * forces in kN, stresses in MPa and steel areas in mm².
 */
import { statusOfRatio, type CheckInput, type CheckRow } from '../../../design-contract';

export const E070_CODE = 'e070';
export const E070_EDITION = '2006';

export type E070Material = 'clay' | 'silica' | 'concrete';
/** Tabla 9: the units with stated strengths, their f'm and v'm, MPa. */
export const E070_UNITS = {
  kingKongHandmade: { material: 'clay', fm: 3.4, vm: 0.5, solid: true },
  kingKongIndustrial: { material: 'clay', fm: 6.4, vm: 0.8, solid: true },
  rejilla: { material: 'clay', fm: 8.3, vm: 0.9, solid: true },
  silicaKingKong: { material: 'silica', fm: 10.8, vm: 1.0, solid: true },
  silicaDedalo: { material: 'silica', fm: 9.3, vm: 1.0, solid: true },
  silicaStandard: { material: 'silica', fm: 10.8, vm: 0.9, solid: false },
  blockP49: { material: 'concrete', fm: 7.3, vm: 0.8, solid: false },
  blockP64: { material: 'concrete', fm: 8.3, vm: 0.9, solid: false },
  blockP74: { material: 'concrete', fm: 9.3, vm: 1.0, solid: false },
  blockP83: { material: 'concrete', fm: 11.8, vm: 1.1, solid: false },
} as const satisfies Record<string, { material: E070Material; fm: number; vm: number; solid: boolean }>;
export type E070Unit = keyof typeof E070_UNITS;

/** Em = 500, 600 or 700·f'm by the unit's material, Gm = 0,4·Em (8.3.7), MPa. */
export function e070Moduli(fm: number, material: E070Material): { Em: number; Gm: number } {
  const Em = { clay: 500, silica: 600, concrete: 700 }[material] * fm;
  return { Em, Gm: 0.4 * Em };
}

export interface E070Tie { b: number; d: number; bars: number; barDia: number; tieDia: number; /** Tie spacing at the ends, m. */ s: number }
export interface E070Wall {
  kind: 'confined' | 'reinforced';
  material: E070Material; fm: number; vm: number;
  zone: 1 | 2 | 3 | 4;
  /** The storey, 1 at the base, and how many the building has. */
  storey: number; storeys: number;
  L: number; t: number; h: number;
  /** Service gravity load with all the live load, and with the reduced one of E.030, kN. */
  pm: number; pg: number;
  /** Shear and moment of the moderate earthquake, kN and kN·m. */
  ve: number; me: number;
  /** Vm1/Ve1 of the first storey under this wall, before its limits; absent in the first storey. */
  crack1?: number;
  fc: number; fy: number;
  /** Tie columns: how many, the longest panel between them (axes), the least gravity on an end one and on an inner one, and the largest when they differ, kN. */
  columns?: { n: number; lm: number; pcEnd: number; pcInner: number; pcEndMax?: number; pcInnerMax?: number; crossWalls: boolean; end: E070Tie; inner?: E070Tie };
  beam?: { b: number; d: number; bars: number; barDia: number };
  /** Horizontal bars: per layer, diameter mm, spacing m. */
  horizontal?: { bars: number; barDia: number; s: number };
  /** Reinforced masonry: vertical bars gathered at each end, and those along the middle. */
  vertical?: { endBars: number; endDia: number; dia: number; s: number };
  /** Reinforced masonry: Mn1/Mu1 of the first storey, absent there. */
  flexure1?: number;
  /** Reinforced masonry: ends with no cross wall, and the spacing of the elements confining them, m. */
  freeEnds?: boolean; edgeConfinement?: number;
  /** Out of the plane: Z·U·C1 of E.030, thickness with render m, weight kN/m³, and how the panel is held. */
  out?: { zuc1: number; e: number; gamma: number; edges: 1 | 2 | 3 | 4; eccentricMoment?: number };
}

export interface E070Result {
  rows: CheckRow[];
  alpha: number; vmr: number; sigma: number;
  /** Vm1/Ve1 as read, and within its limits of 2 and 3 (8.6). */
  crack: number; factor: number;
  vu: number; mu: number; cracked: boolean; needsHorizontal: boolean;
  /** Mn/Mu of a reinforced wall, for the storeys above its first. */
  flexure?: number; vuf?: number;
  /** Held on four edges and within 7.1.1: loads across it need no check (9.2.3). */
  outExempt?: boolean;
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const inp = (symbol: string, value: number, unit?: string): CheckInput => ({ symbol, value: r3(value), ...(unit ? { unit } : {}) });
const row = (key: string, title: string, clause: string, formula: string, demand: number, capacity: number, unit: string, inputs: CheckInput[] = [], extra: Partial<CheckRow> = {}): CheckRow => {
  const ratio = capacity > 0 ? Math.max(0, demand) / capacity : demand > 0 ? Number.POSITIVE_INFINITY : 0;
  return { code: E070_CODE, edition: E070_EDITION, clause, title, titleKey: `check.e070.${key}`, formula, inputs, demand: r3(demand), capacity: r3(capacity), unit, ratio: r3(ratio), status: statusOfRatio(ratio), ...extra };
};
const missing = (key: string, title: string, clause: string, formula: string): CheckRow =>
  ({ code: E070_CODE, edition: E070_EDITION, clause, title, titleKey: `check.e070.${key}`, formula, inputs: [], ratio: null, status: 'notVerified' });
const barArea = (d: number) => (Math.PI * d * d) / 4;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** α = Ve·L/Me, between 1/3 and 1 (8.5.3). */
export const slenderness = (ve: number, me: number, L: number): number => (Math.abs(me) > 1e-9 ? clamp((Math.abs(ve) * L) / Math.abs(me), 1 / 3, 1) : 1);

/** Vm, the shear at which the wall cracks diagonally (8.5.3), kN; v'm no more than 0,319·√f'm (5.1.8). */
export function crackingShear(w: Pick<E070Wall, 'material' | 'fm' | 'vm' | 'L' | 't' | 'pg'>, alpha: number): number {
  const vm = Math.min(w.vm, 0.319 * Math.sqrt(w.fm));
  return (w.material === 'silica' ? 0.35 : 0.5) * vm * 1000 * alpha * w.t * w.L + 0.23 * Math.max(0, w.pg);
}

/** The largest axial stress in service (7.1.1b), MPa. */
export const axialLimit = (fm: number, h: number, t: number): number => Math.max(0, Math.min(0.2 * fm * (1 - (h / (35 * t)) ** 2), 0.15 * fm));

/** Forces in a tie column of the first storey, or of one above that cracks (Tabla 11), kN: shear, tension, compression. */
export function tieColumnForces(o: { vm: number; mu: number; L: number; h: number; lm: number; n: number; pc: number; end: boolean }): { v: number; t: number; c: number } {
  const v = (o.vm * o.lm) / (o.L * (o.n + 1)), f = (o.mu - (o.vm * o.h) / 2) / o.L;
  return o.end
    ? { v: 1.5 * v, t: Math.max(0, f - o.pc), c: Math.max(0, o.pc + f) }
    : { v, t: Math.max(0, (o.vm * o.h) / o.L - o.pc), c: Math.max(0, o.pc - (o.vm * o.h) / (2 * o.L)) };
}

const COVER = 0.02;
const PHI_AXIAL = 0.7, PHI_FRICTION = 0.85, FRICTION = 0.8, PHI_TENSION = 0.9;
/** Core a tie column needs to carry C with its bars, mm² (8.6.3-a.1). */
export const coreArea = (c: number, as: number, fy: number, fc: number, crossWalls: boolean): number =>
  as + Math.max(0, ((c * 1000) / PHI_AXIAL - as * fy) / (0.85 * (crossWalls ? 1 : 0.8) * fc));

/** The widest spacing of a tie column's ties at its ends, m (8.6.3-a.3). */
export function tieSpacing(c: E070Tie, fc: number, fy: number): number {
  const av = 2 * barArea(c.tieDia), tn = (c.b - 2 * COVER) * 1000, ac = c.b * c.d * 1e6, an = tn * (c.d - 2 * COVER) * 1000;
  const s1 = (av * fy) / (0.3 * tn * fc * (ac / an - 1)), s2 = (av * fy) / (0.12 * tn * fc);
  return Math.min(s1, s2, Math.max(c.d * 250, 50), 100) / 1000;
}

function columnRows(rows: CheckRow[], w: E070Wall, c: E070Tie, f: { v: number; t: number; c: number }, end: boolean, cracked: boolean): void {
  const col = w.columns!, k = end ? 'End' : 'Inner', who = end ? 'End tie column' : 'Inner tie column';
  const as = c.bars * barArea(c.barDia), ac = c.b * c.d * 1e6, an = (c.b - 2 * COVER) * (c.d - 2 * COVER) * 1e6;
  const minimum = Math.max((0.1 * w.fc * ac) / w.fy, 4 * barArea(8));
  const clause = cracked ? '8.6.3-a' : '8.6.4';
  rows.push(row(`column${k}Section`, `${who}, section`, '7.2.3, 7.2.5, 8.6.3-a.1', 'b ≥ t; d ≥ 150 mm; Ac ≥ 15·t (cm)', Math.max(w.t / c.b, 0.15 / c.d, (0.15 * w.t * 1e6) / ac), 1, '—', [inp('b', c.b * 1000, 'mm'), inp('d', c.d * 1000, 'mm')]));
  if (end || cracked) rows.push(row(`column${k}Compression`, `${who}, compression`, clause, 'An ≥ As + (C/φ − As·fy)/(0,85·δ·f\'c)', coreArea(f.c, as, w.fy, w.fc, col.crossWalls), an, 'mm²', [inp('C', f.c, 'kN'), inp('φ', PHI_AXIAL), inp('δ', col.crossWalls ? 1 : 0.8)]));
  if (cracked) {
    rows.push(row(`column${k}Friction`, `${who}, shear friction`, '8.6.3-a.1', 'Vc ≤ φ·0,2·f\'c·Ac', f.v, (PHI_FRICTION * 0.2 * w.fc * ac) / 1000, 'kN', [inp('φ', PHI_FRICTION)]));
    const need = (f.v * 1000) / (w.fy * FRICTION * PHI_FRICTION) + (f.t * 1000) / (w.fy * PHI_FRICTION);
    rows.push(row(`column${k}Steel`, `${who}, vertical bars`, '8.6.3-a.2', 'As ≥ Vc/(fy·μ·φ) + T/(fy·φ) ≥ 0,1·f\'c·Ac/fy ≥ 4 Ø8', Math.max(need, minimum), as, 'mm²', [inp('Vc', f.v, 'kN'), inp('T', f.t, 'kN'), inp('μ', FRICTION), inp('As,min', minimum, 'mm²')]));
    rows.push(row(`column${k}Ties`, `${who}, ties at its ends`, '8.6.3-a.3', 's ≤ min(s1; s2; d/4 ≥ 50 mm; 100 mm)', c.s * 1000, tieSpacing(c, w.fc, w.fy) * 1000, 'mm', [inp('Øe', c.tieDia, 'mm'), inp('length', Math.max(450, 1500 * c.d), 'mm')]));
  } else rows.push(row(`column${k}Steel`, `${who}, vertical bars`, clause, end ? 'As ≥ T/(φ·fy) ≥ 0,1·f\'c·Ac/fy ≥ 4 Ø8' : 'As ≥ 0,1·f\'c·Ac/fy ≥ 4 Ø8', Math.max(end ? (f.t * 1000) / (PHI_TENSION * w.fy) : 0, minimum), as, 'mm²', [inp('T', end ? f.t : 0, 'kN'), inp('As,min', minimum, 'mm²')]));
  rows.push(row(`column${k}TieBar`, `${who}, tie diameter`, '8.6.3-a.3', 'Øe ≥ 6 mm', 6, c.tieDia, 'mm'));
}

function confinedRows(rows: CheckRow[], w: E070Wall, r: E070Result): void {
  rows.push(row('storeys', 'Height of the building', '8.6', 'five storeys or fewer', w.storeys, 5, '—'));
  rows.push(row('concrete', 'Concrete of the ties', '7.2.1f', 'f\'c ≥ 17,15 MPa', 17.15, w.fc, 'MPa'));
  const ratio = w.horizontal ? (w.horizontal.bars * barArea(w.horizontal.barDia)) / (w.horizontal.s * 1000 * w.t * 1000) : 0;
  if (r.needsHorizontal) rows.push(row('horizontalSteel', 'Horizontal reinforcement', '8.6.1', 'ρ = As/(s·t) ≥ 0,001, where Vu ≥ Vm, σm ≥ 0,05·f\'m or a first storey of more than three', 0.001, ratio, '—', [inp('Vu', r.vu, 'kN'), inp('Vm', r.vmr, 'kN'), inp('σm', r.sigma, 'MPa')]));
  if (!w.columns) { rows.push(missing('columns', 'Tie columns', '7.2.1a', 'state the tie columns')); }
  else {
    const c = w.columns, lm = c.n <= 2 ? w.L : Math.max(c.lm, w.L / 2);
    rows.push(row('columnSpacing', 'Distance between tie columns', '7.2.1b', '≤ 2·h; 5 m', c.lm, Math.min(2 * w.h, 5), 'm'));
    const forces = (end: boolean) => {
      const pc = end ? c.pcEnd : c.pcInner, most = Math.max(pc, (end ? c.pcEndMax : c.pcInnerMax) ?? pc);
      if (r.cracked) {
        const at = (load: number) => tieColumnForces({ vm: r.vmr, mu: r.mu, L: w.L, h: w.h, lm, n: c.n, pc: load, end });
        return { ...at(pc), c: at(most).c };
      }
      return { v: 0, t: Math.max(0, r.mu / w.L - pc), c: most + r.mu / w.L };
    };
    columnRows(rows, w, c.end, forces(true), true, r.cracked);
    if (c.n > 2) columnRows(rows, w, c.inner ?? c.end, forces(false), false, r.cracked);
  }
  if (!w.beam) rows.push(missing('beam', 'Tie beam', '7.2.1a', 'state the tie beam'));
  else {
    const b = w.beam, as = b.bars * barArea(b.barDia), acs = b.b * b.d * 1e6, lm = !w.columns || w.columns.n <= 2 ? w.L : Math.max(w.columns.lm, w.L / 2);
    const ts = ((r.cracked ? r.vmr : r.vu) * lm) / (2 * w.L), minimum = Math.max((0.1 * w.fc * acs) / w.fy, 4 * barArea(8));
    rows.push(row('beamSection', 'Tie beam, width', '7.2.3', 'b ≥ t', w.t, b.b, 'm'));
    rows.push(row('beamSteel', 'Tie beam, bars', r.cracked ? '8.6.3-b' : '8.6.4-d', 'As ≥ Ts/(φ·fy) ≥ 0,1·f\'c·Acs/fy ≥ 4 Ø8', Math.max((ts * 1000) / (PHI_TENSION * w.fy), minimum), as, 'mm²', [inp('Ts', ts, 'kN'), inp('φ', PHI_TENSION), inp('As,min', minimum, 'mm²')]));
  }
}

/** φ of a reinforced wall in bending with axial load (8.7.3a). */
export const reinforcedPhi = (pu: number, w: Pick<E070Wall, 'fm' | 't' | 'L'>): number => clamp(0.85 - (0.2 * pu) / (0.1 * w.fm * 1000 * w.t * w.L), 0.65, 0.85);
/** Mn = As·fy·D + Pu·L/2, D = 0,8·L (8.7.3b), kN·m. */
export const reinforcedMn = (as: number, fy: number, L: number, pu: number): number => (as * fy * 0.8 * L) / 1000 + (pu * L) / 2;

function reinforcedRows(rows: CheckRow[], w: E070Wall, r: E070Result): void {
  if (!w.vertical || !w.horizontal) { rows.push(missing('reinforcement', 'Reinforcement of the wall', '8.7.1.1', 'state the vertical and the horizontal bars')); return; }
  const v = w.vertical, hz = w.horizontal, first = w.storey === 1;
  const as = v.endBars * barArea(v.endDia), mu = 1.25 * Math.abs(w.me), vu = 1.25 * Math.abs(w.ve);
  const pmin = 0.9 * w.pg, phi = reinforcedPhi(pmin, w), mn = reinforcedMn(as, w.fy, w.L, pmin);
  r.mu = mu; r.vu = vu;
  rows.push(row('flexure', 'In-plane bending', '8.7.3', 'Mu = 1,25·Me ≤ φ·(As·fy·D + Pu·L/2), Pu = 0,9·Pg', mu, phi * mn, 'kN·m', [inp('φ', phi), inp('As', as, 'mm²'), inp('D', 0.8 * w.L, 'm'), inp('Pu', pmin, 'kN')]));
  rows.push(row('endBars', 'Bars at each end', '8.7.3', 'As ≥ 2 Ø3/8″', 2 * barArea(9.5), as, 'mm²'));
  const strong = mu > 0 ? reinforcedMn(as, w.fy, w.L, 1.25 * w.pm) / mu : 1;
  if (first) r.flexure = strong;
  const over = first ? strong : w.flexure1 ?? strong;
  const vuf = first ? Math.max(1.25 * vu * over, r.vmr) : Math.min(1.25 * vu * over, r.vmr);
  r.vuf = vuf;
  const D = Math.abs(w.me) >= Math.abs(w.ve) * w.L ? 0.8 * w.L : w.L, ash = hz.bars * barArea(hz.barDia);
  rows.push(row('shear', 'In-plane shear', '8.7.5', `Vuf = 1,25·Vu·Mn1/Mu1 ${first ? '≥ Vm1' : '≤ Vmi'} ≤ Ash·fy·D/s`, vuf, (ash * w.fy * D) / hz.s / 1000, 'kN', [inp('Mn1/Mu1', over), inp('D', D, 'm'), inp('Ash', ash, 'mm²')]));
  rows.push(row('shearStress', 'Shear stress', '8.7.5', `Vuf/(t·L) ≤ ${first ? '0,10' : '0,20'}·f'm`, vuf / (w.t * w.L * 1000), (first ? 0.1 : 0.2) * w.fm, 'MPa'));
  rows.push(row('rhoH', 'Horizontal reinforcement', '8.7.1.1', 'ρh ≥ 0,001', 0.001, ash / (hz.s * w.t * 1e6), '—'));
  rows.push(row('rhoV', 'Vertical reinforcement along the wall', '8.7.1.1, 8.7.1.11', 'ρv ≥ 0,001', 0.001, barArea(v.dia) / (v.s * w.t * 1e6), '—'));
  rows.push(row('spacingV', 'Spacing of the vertical bars', '8.7.1.11', 's ≤ 450 mm', v.s * 1000, 450, 'mm'));
  if (first) rows.push(row('spacingH', 'Spacing of the horizontal bars', '8.7.1.4', w.zone === 1 ? 's ≤ 800 mm' : 's ≤ 450 mm; 200 mm in more than three storeys', hz.s * 1000, w.zone === 1 ? 800 : w.storeys > 3 ? 200 : 450, 'mm'));
  if (w.freeEnds) {
    const pu = 1.25 * w.pm, su = (pu / (w.t * w.L) + (6 * mu) / (w.t * w.L * w.L)) / 1000;
    if (su < 0.3 * w.fm || !w.edgeConfinement) rows.push(row('edges', 'Compression at the free ends', '8.7.4', 'Pu/A + Mu·y/I < 0,3·f\'m, or confined ends', su, 0.3 * w.fm, 'MPa', [inp('Pu', pu, 'kN')]));
    else rows.push(row('edges', 'Compression at the free ends', '8.7.4', 'confined ends: Db ≥ s/13', (w.edgeConfinement * 1000) / 13, v.endDia, 'mm', [inp('σu', su, 'MPa')]));
  }
}

const TABLE_12: Record<3 | 4, readonly (readonly [number, number])[]> = {
  4: [[1, 0.0479], [1.2, 0.0627], [1.4, 0.0755], [1.6, 0.0862], [1.8, 0.0948], [2, 0.1017], [3, 0.118]],
  3: [[0.5, 0.06], [0.6, 0.074], [0.7, 0.087], [0.8, 0.097], [0.9, 0.106], [1, 0.112], [1.5, 0.128], [2, 0.132]],
};
const TABLE_12_ENDLESS = { 4: 0.125, 3: 0.133 } as const;
/** Tabla 12: the moment coefficient m and the critical dimension a of a panel by the edges that hold it. */
export function panelMoment(edges: 1 | 2 | 3 | 4, L: number, h: number): { m: number; a: number } {
  if (edges === 1) return { m: 0.5, a: h };
  if (edges === 2) return { m: 0.125, a: h };
  const a = edges === 4 ? Math.min(L, h) : L, q = edges === 4 ? Math.max(L, h) / a : h / a, table = TABLE_12[edges];
  if (q > table[table.length - 1]![0]) return { m: TABLE_12_ENDLESS[edges], a };
  if (q <= table[0]![0]) return { m: table[0]![1], a };
  const i = table.findIndex(([x]) => x >= q), [x0, m0] = table[i - 1]!, [x1, m1] = table[i]!;
  return { m: m0 + ((m1 - m0) * (q - x0)) / (x1 - x0), a };
}

function outOfPlaneRows(rows: CheckRow[], w: E070Wall, r: E070Result, meets711: boolean): void {
  const o = w.out;
  if (o?.edges === 4 && meets711 && !o.eccentricMoment) { r.outExempt = true; return; }
  if (!o) { rows.push(missing('outOfPlane', 'Loads across the wall', '9.2.3', 'state how the panel is held, and Z·U·C1')); return; }
  const span = w.kind === 'confined' && w.columns ? w.columns.lm : w.L, { m, a } = panelMoment(o.edges, span, w.h);
  const q = 0.8 * o.zuc1 * o.gamma * o.e, mt = m * q * a * a + (o.eccentricMoment ?? 0);
  const fb = (6 * mt) / (w.t * w.t) / 1000, fa = w.pg / (w.L * w.t) / 1000;
  const input = [inp('w', q, 'kN/m²'), inp('m', m), inp('a', a, 'm'), inp('fa', fa, 'MPa'), inp('fm', fb, 'MPa')];
  if (w.storey === 1) rows.push(row('outCompression', 'Across the wall, compression', '9.2.7a', 'fa + fm ≤ 0,25·f\'m', fa + fb, 0.25 * w.fm, 'MPa', input));
  if (w.storey === w.storeys) rows.push(row('outTension', 'Across the wall, tension', '9.2.7b', 'fm − fa ≤ f\'t', fb - fa, w.kind === 'confined' ? 0.15 : 0.3, 'MPa', input));
  const Fa = 0.2 * w.fm * (1 - (w.h / (35 * w.t)) ** 2);
  rows.push(row('outCombined', 'Across the wall, combined', '9.2.7c', 'fa/Fa + fm/Fm ≤ 1,33', Fa > 0 ? fa / Fa + fb / (0.4 * w.fm) : Number.POSITIVE_INFINITY, 1.33, '—', input));
}

export function e070Wall(w: E070Wall): E070Result {
  const alpha = slenderness(w.ve, w.me, w.L), vmr = crackingShear(w, alpha), sigma = Math.max(0, w.pm) / (w.L * w.t) / 1000;
  const ve = Math.abs(w.ve), crack = w.storey === 1 || w.crack1 === undefined ? (ve > 1e-9 ? vmr / ve : Infinity) : w.crack1;
  const factor = clamp(crack, 2, 3), vu = ve * factor, mu = Math.abs(w.me) * factor;
  const cracked = w.storey === 1 || vu > vmr * (1 + 1e-9);
  const needsHorizontal = vu >= vmr * (1 - 1e-9) || sigma >= 0.05 * w.fm || (w.storeys > 3 && w.storey === 1);
  const rows: CheckRow[] = [], r: E070Result = { rows, alpha, vmr, sigma, crack, factor, vu, mu, cracked, needsHorizontal };
  const thin = w.zone === 1 ? 25 : 20;
  rows.push(row('thickness', 'Thickness', '7.1.1a', `t ≥ h/${thin}`, w.h / thin, w.t, 'm', [inp('h', w.h, 'm')]));
  rows.push(row('axial', 'Axial stress in service', '7.1.1b', 'σm = Pm/(L·t) ≤ min(0,2·f\'m·[1 − (h/35t)²]; 0,15·f\'m)', sigma, axialLimit(w.fm, w.h, w.t), 'MPa', [inp('Pm', w.pm, 'kN'), inp('f\'m', w.fm, 'MPa')]));
  const meets711 = rows.every((x) => x.status !== 'fail');
  rows.push(row('cracking', 'Cracking in the moderate earthquake', '8.5.2', 'Ve ≤ 0,55·Vm', ve, 0.55 * vmr, 'kN', [inp('α', alpha), inp('v\'m', w.vm, 'MPa'), inp('Pg', w.pg, 'kN'), inp('Vm', vmr, 'kN')]));
  if (w.kind === 'confined') confinedRows(rows, w, r); else reinforcedRows(rows, w, r);
  outOfPlaneRows(rows, w, r, meets711);
  return r;
}

export interface E070Storey { direction: 'x' | 'y'; storey: number; area: number; walls: readonly { L: number; t: number; vmr: number }[]; vSevere: number }
/** Whether a wall is long enough to count against the earthquake (6.4). */
export const countsForShear = (L: number): boolean => L >= 1.2 - 1e-9;
/** A storey's walls in one direction: the least density (7.1.2b) and the shear of the severe earthquake (8.5.4). */
export function e070StoreyRows(s: E070Storey, o: { z: number; u: number; s: number; storeys: number }): CheckRow[] {
  const walls = s.walls.filter((w) => countsForShear(w.L)), sum = walls.reduce((a, w) => a + w.vmr, 0);
  const rows = [row('storeyShear', 'Shear strength of the storey', '8.5.4', 'ΣVm ≥ VE', s.vSevere, sum, 'kN', [inp('walls', walls.length)])];
  if (s.area > 0) rows.push(row('density', 'Density of walls', '7.1.2b', 'Σ(L·t)/Ap ≥ Z·U·S·N/56', (o.z * o.u * o.s * o.storeys) / 56, walls.reduce((a, w) => a + w.L * w.t, 0) / s.area, '—', [inp('Ap', s.area, 'm²')]));
  return rows;
}
