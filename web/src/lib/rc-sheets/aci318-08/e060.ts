import type { Aci08Set } from './basis';

/** Where E.060:2009 keeps what ACI 318-08 says under another number; it follows the numbering of 318-05, with cracking, temperature steel and deflection in its chapter 9. */
const CLAUSES: Record<string, string> = {
  '5.1': '9.4', '7.6.5': '10.5.4', '7.12.2': '9.7.2', '7.12.2.1': '9.7.2', '7.12.2.2': '9.7.3',
  '8.3.3': '8.3.4', '8.5.1': '8.5.2', '8.9.2': '8.7.3', '8.12': '8.10', '8.13.2': '8.11.2', '8.13.3': '8.11.3', '8.13.6.1': '8.11.5', '8.13.8': '8.11.8',
  '9.5': '9.6', '9.5.2': '9.6.2', '9.5.2.3': '9.6.2.3', '9.5.2.5': '9.6.2.5', '9.5.3.3': '9.6.3.3',
  'Tabla 9.5(a)': 'Tabla 9.1', 'Tabla 9.5(b)': 'Tabla 9.2', 'Tabla 9.5(c)': 'Tabla 9.3',
  '10.5.1': '10.5.1, 10.5.2', '10.6.4': '9.9.3', '10.6.7': '9.9.6',
  '10.10.1': '10.12.2', '10.10.1.2': '10.11.2', '10.10.4': '10.13.4.1', '10.10.5.2': '10.11.4.2', '10.10.6': '10.12.3', '10.10.7': '10.13', '10.10.7.4': '10.13.4.3',
  '11.4.6.3': '11.5.6.2', '11.9.9': '11.10.7, 11.10.10', '11.11.6': '11.12.5', '11.11.7': '11.12.6', '11.11.7.2': '11.12.6.2',
  '12.10.5.1': '12.10.5(a)', '12.10.5.3': '12.10.5(b)',
  '13.3.8.5': '13.3.8.4', '14.3.4': '14.3.2', '14.3.5': '14.3.3', '14.3.6': '14.3.4', '14.3.7': '14.10.3',
};

const CHAPTER_11: Array<[RegExp, string]> = [[/^11\.2(?=\.|$)/, '11.3'], [/^11\.4(?=\.|$)/, '11.5'], [/^11\.5(?=\.|$)/, '11.6'], [/^11\.9(?=\.|$)/, '11.10'], [/^11\.11(?=\.|$)/, '11.12']];

const clauseOf = (x: string): string => {
  const own = CLAUSES[x];
  if (own) return own;
  const moved = CHAPTER_11.find(([from]) => from.test(x));
  return moved ? x.replace(...moved) : x;
};

/** Peru's E.060:2009: ACI 318-05 with φ of 0.90, 0.70 and 0.85 read on the axial force, the 1.2·Mcr least steel, Z for cracking and its own walls. */
export const E060_SET: Aci08Set = {
  id: 'e060',
  ref: (clauses) => [...new Set(clauses.split(', ').flatMap((x) => clauseOf(x).split(', ')))].join(', '),
  axialCap: 0.8, rhoMax: 0.06, spiral: { phi: 0.75, cap: 0.85 }, ringBars: 4,
  tieDia: (dia) => (dia <= 16 ? 8 : dia <= 25.4 ? 9.5 : 12.7),
  tieText: 'db ≤ 5/8" → 8 mm; ≤ 1" → 3/8"; > 1" → 1/2"',
  walls: 'e060',
  joist: { clause: '8.13.3', limits: ({ bw }) => ({ depth: 3.5 * bw, spacing: 0.75, spacingText: '75 cm', centres: false }) },
  phiTies: 0.7, phiShear: 0.85, phiByAxial: true,
  minSteel: { root: 0.22, flat: 0, cracking: 1.2 },
  shrinkage: (fy) => (fy < 420 - 1 ? 0.002 : 0.0018),
  meshMax: 0.4, distribution: 3,
  crack: 'z',
  development: { good: [2.6, 2.1], poor: [1.1 / 0.8, 1.1], smallUpTo: 19.1 },
  weakLap: 1.3,
  swayIndex: 0.06, cmMin: 0.4, slendernessMax: 100, secondOrder: { most: 2.5, of: 'sway', clause: '10.13.6' },
  cutWithStirrups: false, crackedInertia: true,
  load: { wu: (d, l) => 1.4 * d + 1.7 * l, formula: '1,4CM + 1,7CV', clause: '9.2.1' },
};
