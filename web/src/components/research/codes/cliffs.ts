import { ax, type Theorem } from './data';

export type ScenarioId = 'shear' | 'partition' | 'snow' | 'column' | 'torsion' | 'factors' | 'zones' | 'girder';
export type GroupId = 'aci' | 'asce' | 'ec3' | 'tbdy' | 'eurasia' | 'argentina';

export const GROUPS: readonly { id: GroupId; scenarios: readonly ScenarioId[] }[] = [
  { id: 'aci', scenarios: ['shear'] },
  { id: 'asce', scenarios: ['partition', 'snow'] },
  { id: 'ec3', scenarios: ['column'] },
  { id: 'tbdy', scenarios: ['torsion'] },
  { id: 'eurasia', scenarios: ['factors'] },
  { id: 'argentina', scenarios: ['zones', 'girder'] },
];

export const groupOf = (id: ScenarioId) => GROUPS.find((g) => g.scenarios.includes(id))!;

const sqrt = Math.sqrt;

const SHEAR = { av: 97.164, bw: 606.32, d: 1500, s: 177.7, fyt: 420, r: 0.14 };
const kN = (stress: number) => (stress * SHEAR.bw * SHEAR.d) / 1000;

export const shear = {
  avMin: (fc: number) => (Math.max(0.062 * sqrt(fc), 0.35) * SHEAR.bw * SHEAR.s) / SHEAR.fyt,
  fcCrit: () => ((SHEAR.av * SHEAR.fyt) / (0.062 * SHEAR.bw * SHEAR.s)) ** 2,
  vs: () => (SHEAR.av * SHEAR.fyt * SHEAR.d) / SHEAR.s / 1000,
  lambdaS: () => sqrt(2 / (1 + 0.004 * SHEAR.d)),
  vcA: (fc: number) => kN(Math.max(0.17, 0.66 * SHEAR.r) * sqrt(fc)),
  vcC: (fc: number) => kN(0.66 * shear.lambdaS() * SHEAR.r * sqrt(fc)),
  floor25: (fc: number) => kN(0.083 * sqrt(fc)),
  vn19: (fc: number) => (SHEAR.av >= shear.avMin(fc) ? shear.vcA(fc) : shear.vcC(fc)) + shear.vs(),
  vn25: (fc: number) => (SHEAR.av >= shear.avMin(fc) ? shear.vcA(fc) : Math.max(shear.vcC(fc), shear.floor25(fc))) + shear.vs(),
  atCrit: () => shear.vcA(shear.fcCrit()) + shear.vs(),
};

export const partitions = {
  asce: (L: number) => L + (L >= 3.83 ? 0 : 0.72),
  cirsoc: (L: number) => L + (L > 3.85 ? 0 : 0.75),
  taper: (L: number) => L + (L >= 4.6 ? 0 : L <= 3.85 ? 0.75 : 4.6 - L),
};

export const snow = {
  asce: (slope: number, pg = 1, ce = 1) => (slope < 15 ? Math.max(0.7 * ce * pg, Math.min(pg, 1.44)) : 0.7 * ce * pg),
  taper: (slope: number, pg = 1, ce = 1) => Math.max(0.7 * ce * pg, slope < 15 ? Math.min(pg, 1.44) : slope >= 20 ? 0 : (Math.min(pg, 1.44) * (20 - slope)) / 5),
};

export const torsion = (eta: number) => (eta <= 1.2 || eta > 2 ? 1 : (eta / 1.2) ** 2);

export const factors = {
  sp20: (q: number) => q * (q < 2 ? 1.3 : 1.2),
  gb: (q: number) => q * (q <= 4 ? 1.5 : 1.4),
  tcvn: (q: number) => q * 1.3,
};

export const GAMMA_R = 1.5;

export const zoneFloors = {
  zone2: () => 0.11 * 0.3 * GAMMA_R,
  zone3: (R: number) => (0.8 * 0.25 * 1.2) / R,
  zone4: (R: number) => (0.8 * 0.35 * 1.2) / R,
  zone3Fixed: (R: number) => Math.max(0.11 * 0.35 * GAMMA_R, (0.8 * 0.25 * 1.2 * GAMMA_R) / R),
};

const COLUMN = { n: 0.35, m: 0.74, alpha: 0.13, alphaLT: 0.34, cm: 0.4, length: 1.8, lambdaY: 0.157, lambdaZ: 0.363, lambdaLT: 0.216, longLength: 3.6, longLambdaZ: 0.725, longLambdaLT: 0.404 };

const crossing = (short: number, long: number) => COLUMN.length + ((0.4 - short) * (COLUMN.longLength - COLUMN.length)) / (long - short);

const between = (L: number, short: number, long: number) => short + ((L - COLUMN.length) * (long - short)) / (COLUMN.longLength - COLUMN.length);

export function chi(lambda: number, alpha: number): number {
  if (lambda <= 0.2) return 1;
  const phi = 0.5 * (1 + alpha * (lambda - 0.2) + lambda * lambda);
  return 1 / (phi + sqrt(phi * phi - lambda * lambda));
}

export function chiLT(lambda: number, alpha: number): number {
  if (lambda <= 0.4) return 1;
  const phi = 0.5 * (1 + alpha * (lambda - 0.4) + 0.75 * lambda * lambda);
  return 1 / (phi + sqrt(phi * phi - 0.75 * lambda * lambda));
}

export const column = {
  lambdaY: (L: number) => (COLUMN.lambdaY * L) / COLUMN.length,
  lambdaZ: (L: number) => between(L, COLUMN.lambdaZ, COLUMN.longLambdaZ),
  lambdaLT: (L: number) => between(L, COLUMN.lambdaLT, COLUMN.longLambdaLT),
  chiLT: (L: number) => chiLT(column.lambdaLT(L), COLUMN.alphaLT),
  u661: (L: number) => {
    const ly = column.lambdaY(L);
    const ny = COLUMN.n / chi(ly, COLUMN.alpha);
    const kyy = Math.min(COLUMN.cm * (1 + (ly - 0.2) * ny), COLUMN.cm * (1 + 0.8 * ny));
    return ny + (kyy * COLUMN.m) / column.chiLT(L);
  },
  u662: (L: number) => {
    const lz = column.lambdaZ(L);
    const nz = COLUMN.n / chi(lz, COLUMN.alpha);
    const reduced = 1 - (0.1 * lz * nz) / (COLUMN.cm - 0.25);
    const kzy = lz < 0.4 ? Math.min(0.6 + lz, reduced) : Math.max(reduced, 1 - (0.1 * nz) / (COLUMN.cm - 0.25));
    return nz + (kzy * COLUMN.m) / column.chiLT(L);
  },
  passes: (L: number) => column.u661(L) <= 1 && column.u662(L) <= 1,
};

const GIRDER = { E: 200000, Fyf: 450, Fr: 69, Cb: 1.17, rt: 13.8 };

export const girder = {
  lp: () => 1.1 * GIRDER.rt * sqrt(GIRDER.E / GIRDER.Fyf),
  lr: () => Math.PI * GIRDER.rt * sqrt(GIRDER.E / (GIRDER.Fyf - GIRDER.Fr)),
  elastic: (Lb: number) => Math.min((1970000 * GIRDER.Cb) / (Lb / GIRDER.rt) ** 2, GIRDER.Fyf),
  printed: (Lb: number) => {
    if (Lb <= girder.lp()) return GIRDER.Fyf;
    if (Lb > girder.lr()) return girder.elastic(Lb);
    const t = (Lb - girder.lp()) / (girder.lr() - girder.lp());
    return Math.min(GIRDER.Cb * (GIRDER.Fyf - (GIRDER.Fyf - GIRDER.Fr) * t), GIRDER.Fyf);
  },
  fixed: (Lb: number) => {
    if (Lb <= girder.lp()) return GIRDER.Fyf;
    if (Lb > girder.lr()) return girder.elastic(Lb);
    const t = (Lb - girder.lp()) / (girder.lr() - girder.lp());
    return Math.min(GIRDER.Cb * (GIRDER.Fyf - GIRDER.Fr * t), GIRDER.Fyf);
  },
};

export type SeriesKey = 'printed' | 'printedAlt' | 'reference' | 'baseline';

export type Scenario = {
  id: ScenarioId;
  findingId: string;
  min: number;
  max: number;
  step: number;
  initial: number;
  xDigits: number;
  xStep: number;
  yMin: number;
  yMax: number;
  yStep: number;
  yDigits: number;
  breakpoints: () => number[];
  series: { key: SeriesKey; f: (x: number) => number }[];
  limit?: number;
  theorems: readonly Theorem[];
};

const cc = (module: string, name: string): Theorem => ({ name: `CodeContradictions.Auto.${module}.${name}`, file: `Auto/${module}.lean`, lib: 'CodeContradictions' });
const trans = (name: string): Theorem => ({ name: `CodeContradictions.Transcontinental.${name}`, file: 'TranscontinentalTheorems.lean', lib: 'CodeContradictions' });

export const SCENARIOS: readonly Scenario[] = [
  {
    id: 'shear',
    findingId: 'aci-shear',
    min: 30,
    max: 45,
    step: 0.01,
    initial: 37.86,
    xDigits: 2,
    xStep: 5,
    yMin: 0,
    yMax: 1400,
    yStep: 200,
    yDigits: 0,
    breakpoints: () => [shear.fcCrit()],
    series: [
      { key: 'printed', f: shear.vn19 },
      { key: 'reference', f: shear.vn25 },
    ],
    theorems: [cc('Aci31819Shear', 'c22_5_5_1_fc_Vn_318_19_monotone'), trans('aci318_25_fc_Vn_residual_cliff_exact')],
  },
  {
    id: 'partition',
    findingId: 'asce-partition',
    min: 3,
    max: 5,
    step: 0.01,
    initial: 4,
    xDigits: 2,
    xStep: 0.5,
    yMin: 3,
    yMax: 5.5,
    yStep: 0.5,
    yDigits: 1,
    breakpoints: () => [3.83, 3.85, 4.6],
    series: [
      { key: 'printed', f: partitions.asce },
      { key: 'printedAlt', f: partitions.cirsoc },
      { key: 'reference', f: partitions.taper },
    ],
    theorems: [ax('asce_not_monotone'), ax('taper_never_below_cirsoc')],
  },
  {
    id: 'snow',
    findingId: 'asce-snow',
    min: 0,
    max: 30,
    step: 0.1,
    initial: 15,
    xDigits: 1,
    xStep: 5,
    yMin: 0,
    yMax: 1.2,
    yStep: 0.2,
    yDigits: 1,
    breakpoints: () => [15, 20],
    series: [
      { key: 'printed', f: (x) => snow.asce(x) },
      { key: 'reference', f: (x) => snow.taper(x) },
    ],
    theorems: [ax('asce_snow_cliff'), ax('taper_snow_never_below')],
  },
  {
    id: 'column',
    findingId: 'ec3-662',
    min: 1.8,
    max: 3.6,
    step: 0.05,
    initial: 1.8,
    xDigits: 2,
    xStep: 0.3,
    yMin: 0.6,
    yMax: 1.1,
    yStep: 0.1,
    yDigits: 1,
    breakpoints: () => [crossing(COLUMN.lambdaZ, COLUMN.longLambdaZ), crossing(COLUMN.lambdaLT, COLUMN.longLambdaLT)],
    series: [
      { key: 'printed', f: column.u662 },
      { key: 'reference', f: column.u661 },
    ],
    limit: 1,
    theorems: [trans('ec3_heb400_s460_longer_column_passes_exact_curves')],
  },
  {
    id: 'torsion',
    findingId: 'tbdy-torsion',
    min: 1,
    max: 3,
    step: 0.01,
    initial: 2.01,
    xDigits: 2,
    xStep: 0.5,
    yMin: 0,
    yMax: 3,
    yStep: 0.5,
    yDigits: 1,
    breakpoints: () => [1.2, 2],
    series: [{ key: 'printed', f: torsion }],
    theorems: [ax('tbdy_torsion_step')],
  },
  {
    id: 'factors',
    findingId: 'sp20-step',
    min: 1,
    max: 6,
    step: 0.01,
    initial: 2.1,
    xDigits: 2,
    xStep: 1,
    yMin: 0,
    yMax: 9,
    yStep: 1,
    yDigits: 0,
    breakpoints: () => [2, 4],
    series: [
      { key: 'printed', f: factors.sp20 },
      { key: 'printedAlt', f: factors.gb },
      { key: 'reference', f: factors.tcvn },
    ],
    theorems: [ax('sp20_factor_step'), ax('gb_factor_step'), ax('tcvn_monotone')],
  },
  {
    id: 'zones',
    findingId: 'c103-zones',
    min: 3,
    max: 7,
    step: 0.05,
    initial: 7,
    xDigits: 2,
    xStep: 1,
    yMin: 0,
    yMax: 0.12,
    yStep: 0.02,
    yDigits: 2,
    breakpoints: () => [(0.8 * 0.25 * 1.2) / zoneFloors.zone2(), (0.8 * 0.35 * 1.2) / zoneFloors.zone2()],
    series: [
      { key: 'baseline', f: () => zoneFloors.zone2() },
      { key: 'printed', f: zoneFloors.zone3 },
      { key: 'printedAlt', f: zoneFloors.zone4 },
      { key: 'reference', f: zoneFloors.zone3Fixed },
    ],
    theorems: [cc('Cirsoc103I', 'c6_2_2_Cmin_Z3_vs_Z2_SE_positive')],
  },
  {
    id: 'girder',
    findingId: 'c301-lr',
    min: 200,
    max: 1600,
    step: 5,
    initial: 990,
    xDigits: 0,
    xStep: 200,
    yMin: 0,
    yMax: 500,
    yStep: 100,
    yDigits: 0,
    breakpoints: () => [girder.lp(), girder.lr()],
    series: [
      { key: 'printed', f: girder.printed },
      { key: 'reference', f: girder.fixed },
    ],
    theorems: [cc('Cirsoc301', 'F_5_2_continuity_Lr'), ax('cirsoc_F53_jumps')],
  },
];

export function scenario(id: ScenarioId): Scenario {
  return SCENARIOS.find((s) => s.id === id)!;
}

export function snap(s: Scenario, value: number): number {
  const steps = Math.round((Math.min(s.max, Math.max(s.min, value)) - s.min) / s.step);
  return Number((s.min + steps * s.step).toFixed(6));
}

export function grid(s: Scenario): number[] {
  const n = Math.round((s.max - s.min) / s.step);
  const xs = Array.from({ length: n + 1 }, (_, i) => Number((s.min + i * s.step).toFixed(6)));
  for (const b of s.breakpoints()) {
    if (b > s.min && b < s.max) xs.push(b - 1e-6, b + 1e-6);
  }
  return xs.sort((a, b) => a - b);
}
