import type { Theorem } from './data';

export const SHARES = [0.3, 0.5, 0.7] as const;
export type Share = (typeof SHARES)[number];

export type ReliabilityStatus = 'implemented' | 'checked' | 'confirm' | 'loadSide';

export type ReliabilityRow = {
  id: string;
  label: string;
  beta: readonly [number, number, number];
  status: ReliabilityStatus;
};

export const RELIABILITY: readonly ReliabilityRow[] = [
  { id: 'in', label: 'IS 456 · 1.5(D + L), γs 1.15', beta: [4.54, 3.65, 3.1], status: 'confirm' },
  { id: 'eg', label: 'ECP 203 · HK · TS 500 · 1.4D + 1.6L, γs 1.15', beta: [4.38, 3.65, 3.2], status: 'checked' },
  { id: 'aci99', label: 'ACI 318-99 · E.060 · MR 2566 · 1.4D + 1.7L, φ 0.90', beta: [4.3, 3.65, 3.24], status: 'confirm' },
  { id: 'en610', label: 'EN 1990 6.10 · DE · FR · ES', beta: [4.11, 3.42, 2.98], status: 'checked' },
  { id: 'br', label: 'NBR · 1.4(D + L), γs 1.15', beta: [4.13, 3.34, 2.82], status: 'confirm' },
  { id: 'ca', label: 'NBC 2020 · CSA φs 0.85', beta: [3.94, 3.36, 2.98], status: 'loadSide' },
  { id: 'uk', label: 'EN 1990 · UK NA', beta: [3.79, 3.25, 2.89], status: 'implemented' },
  { id: 'asce', label: 'ASCE 7 · ACI 318', beta: [3.56, 3.17, 2.91], status: 'implemented' },
  { id: 'cn', label: 'GB 55001, γs 1.11', beta: [3.75, 3.17, 2.8], status: 'confirm' },
  { id: 'mx', label: 'NTC 2023 CDMX · group B', beta: [3.92, 3.17, 2.69], status: 'confirm' },
  { id: 'en610ab', label: 'EN 1990 6.10a/b', beta: [3.48, 3.07, 2.81], status: 'implemented' },
  { id: 'vn', label: 'TCVN 2737:2023', beta: [2.95, 2.6, 2.34], status: 'confirm' },
  { id: 'ru', label: 'SP 20.13330 · SP 63', beta: [2.77, 2.38, 2.1], status: 'confirm' },
];

export function rankedRows(share: Share): { row: ReliabilityRow; beta: number }[] {
  const i = SHARES.indexOf(share);
  return RELIABILITY.map((row) => ({ row, beta: row.beta[i] })).sort((a, b) => b.beta - a.beta || RELIABILITY.indexOf(a.row) - RELIABILITY.indexOf(b.row));
}

export function rank(rows: readonly { beta: number }[], i: number): { rank: number; tied: boolean } {
  const beta = rows[i].beta;
  return { rank: rows.filter((r) => r.beta > beta).length + 1, tied: rows.filter((r) => r.beta === beta).length > 1 };
}

export const BETA_RANGE = [2.1, 4.54] as const;

export const SHEAR_TABLE = {
  d: [200, 500, 1000, 2000, 3000],
  rho: [0.2, 1, 0.2, 0.2, 0.2],
  aci14: [0.637, 0.637, 0.637, 0.637, 0.637],
  aci19: [0.312, 0.435, 0.197, 0.147, 0.122],
  en: [0.495, 0.573, 0.305, 0.27, 0.258],
} as const;

export const SHEAR_GAP = 5.21;

export const SEISMIC_TABLE = {
  T: [0.05, 0.1, 0.2, 0.4],
  tbdy: [1.71, 1.88, 1.45, 1.0],
  en: [1.88, 1.62, 1.37, 1.37],
  reduction: [
    [6.2, 3.6, 2.6],
    [8.0, 4.3, 3.9],
    [8.0, 5.5, 5.9],
    [8.0, 8.0, 5.9],
  ],
} as const;

export const SEISMIC_GAP = 1.88;

export type ChartTab = 'shear' | 'seismic';

const reliability = (name: string): Theorem => ({ name, file: 'Reliability.lean', lib: 'BuildingCodes' });
export const RELIABILITY_THEOREMS: readonly Theorem[] = [reliability('failure_prob_antitone'), reliability('en_610ab_not_safer_than_aci')];
