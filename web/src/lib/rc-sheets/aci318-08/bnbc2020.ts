import type { Aci08Set } from './basis';

/** Where BNBC 2020, Part VI, keeps in its chapters 6 and 8 a clause of ACI 318-08 that `SECTIONS` does not carry over. */
const CLAUSES: Record<string, string> = {
  '5.1': '6.1.3.6', '3.5.3': '6.1.3.5',
  '7.1.1': '8.1.2.1', '7.11.1': '8.1.10.1', '7.10.4': '8.1.9.3', '7.10.5.1': '8.1.9.4(a)', '7.10.5.2': '8.1.9.4(b)', '7.10.5.3': '8.1.9.4(c)',
  '7.12.2': '8.1.11.2', '7.12.2.1': '8.1.11.2(a)', '7.12.2.2': '8.1.11.2(c)', '7.13.2.2': '8.1.12.2(b)',
  '8.3.3': '6.1.4.3', '8.5.1': '6.1.7.1', '8.9.2': '6.1.6.2', '8.12': '6.1.13', '8.13.6.1': '6.1.14.6.1',
  '9.1.1': '6.2.1.1', '9.3.2': '6.2.3.2',
  'Tabla 9.5(a)': 'Tabla 6.6.1', 'Tabla 9.5(b)': 'Tabla 6.6.2', 'Tabla 9.5(c)': 'Tabla 6.6.3',
  '12.10.5.1': '8.2.7.5(a)', '12.10.5.2': '8.2.7.5(b)', '12.10.5.3': '8.2.7.5(c)',
};

const SECTIONS: Readonly<Record<string, string>> = {
  '7.1': '8.1.2', '7.2': '8.1.2', '7.6': '8.1.6', '8.13': '6.1.14', '9.5': '6.2.5',
  '11.1': '6.4.1', '11.2': '6.4.2', '11.4': '6.4.3', '11.5': '6.4.4', '11.9': '6.4.8', '11.11': '6.4.10',
  '12.1': '8.2.1', '12.2': '8.2.3', '12.3': '8.2.4', '12.5': '8.2.6', '12.10': '8.2.7', '12.11': '8.2.8', '12.12': '8.2.9',
  '12.14': '8.2.12', '12.15': '8.2.13', '12.16': '8.2.14', '12.17': '8.2.15',
};
const CHAPTERS: Readonly<Record<string, string>> = { 10: '6.3', 13: '6.5', 14: '6.6' };

function clauseOf(x: string): string {
  if (CLAUSES[x]) return CLAUSES[x]!;
  const [chapter = '', section = '', ...rest] = x.split('.');
  // 11.4.1, the types of shear reinforcement, is 6.4.3.1 together with 11.4.2.
  if (x.startsWith('11.4.')) rest[0] = String(Number(rest[0]) - 1);
  const moved = SECTIONS[`${chapter}.${section}`] ?? (CHAPTERS[chapter] && `${CHAPTERS[chapter]}.${section}`);
  return moved ? [moved, ...rest].join('.') : x;
}

/** Bangladesh's BNBC 2020: ACI 318-08 renumbered, with 6 % of steel in a column at most. Table 8.2.3.2 leaves small bars of the "other cases" blank: theirs is (6.8.1) with ψs = 0.8 and one bar diameter of confinement. */
export const BNBC_SET: Aci08Set = {
  id: 'bnbc',
  ref: (clauses) => [...new Set(clauses.split(', ').map(clauseOf))].join(', '),
  axialCap: 0.8, rhoMax: 0.06, spiral: { phi: 0.75, cap: 0.85 }, ringBars: 4,
  tieDia: (dia) => (dia <= 32 ? 10 : 12),
  tieText: 'db ≤ 32 → Ø10; > 32 → Ø12',
  walls: 'aci',
  joist: { clause: '8.13.3', limits: ({ bw }) => ({ depth: 3.5 * bw, spacing: 0.75, spacingText: '75 cm', centres: false }) },
  phiTies: 0.65, phiShear: 0.75, phiByAxial: false,
  minSteel: { root: 0.25, flat: 1.4 },
  shrinkage: (fy) => (fy < 420 - 1 ? 0.002 : Math.max(0.0014, 0.0018 * 420 / Math.max(fy, 420))),
  meshMax: 0.45, distribution: 5, crack: 'spacing',
  development: { good: [2.1, 1.7], poor: [1.1 / 0.8, 1.1], smallUpTo: 19 }, weakLap: 4 / 3,
  swayIndex: 0.05, cmMin: 0, secondOrder: { most: 1.4, of: 'moment', clause: '10.10.2.1' }, cutWithStirrups: true, crackedInertia: false,
  load: { wu: (d, l) => Math.max(1.4 * d, 1.2 * d + 1.6 * l), formula: 'max(1,4D; 1,2D + 1,6L)', clause: '2.7.3.1' },
  materials: { fcMin: 17, fyMax: 550 },
};
