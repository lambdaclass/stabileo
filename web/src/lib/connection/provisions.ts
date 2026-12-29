/**
 * The provisions a joint is designed by: CIRSOC 301-2018 Cap. J, or ABNT NBR 8800:2024 (5.7 and 6).
 * Every strength is a design one, in kN; the clause modules read them and restate no code.
 */
export const BOLT_GRADES = ['A307', 'A325', 'A490'] as const;
export type BoltGrade = (typeof BOLT_GRADES)[number];
/** Whether the threads lie in a shear plane. */
export type ThreadCondition = 'included' | 'excluded';

export type JointCodeId = 'cirsoc301' | 'nbr8800';

/** CIRSOC 301 Tabla J.3.2, MPa. It gives A307 no threads-excluded value. */
const CIRSOC_NOMINAL: Record<BoltGrade, { fnt: number; included: number; excluded: number | null }> = {
  A307: { fnt: 260, included: 140, excluded: null },
  A325: { fnt: 620, included: 330, excluded: 415 },
  A490: { fnt: 778, included: 414, excluded: 517 },
};

/** NBR 8800 Tabela A.3, MPa. */
const NBR_FUB: Record<BoltGrade, number> = { A307: 415, A325: 830, A490: 1040 };
const GA1 = 1.1, GA2 = 1.35;

/** Nominal bolt area, cm². */
export const boltAreaCm2 = (diameterMm: number): number => (Math.PI * (diameterMm / 10) ** 2) / 4;

/** CIRSOC 301 `Fnv`, MPa, or null where Tabla J.3.2 has no row. */
export const nominalShearMPa = (grade: BoltGrade, threads: ThreadCondition): number | null => CIRSOC_NOMINAL[grade][threads];
/** CIRSOC 301 `Fnt`, MPa. */
export const nominalTensionMPa = (grade: BoltGrade): number => CIRSOC_NOMINAL[grade].fnt;

export type JointClause = 'boltShear' | 'boltTension' | 'combined' | 'bearing' | 'spacing' | 'edge' | 'maxSpacing' | 'hole'
  | 'weldStrength' | 'weldTable' | 'weldMin' | 'weldMax' | 'weldLength' | 'baseMetal'
  | 'tensionYield' | 'tensionRupture' | 'compression' | 'shearYield' | 'shearRupture' | 'blockShear' | 'blockCap' | 'prying'
  | 'flangeBending' | 'webYielding' | 'webCrippling' | 'webBuckling' | 'panelZone';

export interface JointProvisions {
  id: JointCodeId;
  clause: Record<JointClause, string>;
  /** One bolt, one shear plane; null where the code tabulates no value. */
  boltShear(d: number, grade: BoltGrade, threads: ThreadCondition): number | null;
  boltTension(d: number, grade: BoltGrade): number;
  /** One bolt's tension strength left beside a shear per plane, kN. */
  tensionBeside(d: number, grade: BoltGrade, threads: ThreadCondition, shearKN: number): number | null;
  /** The factor on bolt bearing, and on rupture of the connected parts. */
  rupture: number;
  yielding: number;
  /** Compression of a short connecting element (KL/r ≤ 25). */
  compression: number;
  weld: number;
  /** The plates, anchors and electrode a joint is drawn with, MPa. */
  plate: { Fy: number; Fu: number };
  electrode: number;
  minimumLeg(thickerMm: number, thinnerMm: number): number;
  maximumLeg(thinnerMm: number): number;
  minimumWeldLength(legMm: number): number;
  submergedThroat(legMm: number): number;
  /** Least design force of a connection, kN. */
  minimumForce: number;
  webCripplingFactor: { interior: number; phi: number };
}

export const CIRSOC_301: JointProvisions = {
  id: 'cirsoc301',
  clause: {
    boltShear: 'J.3.6', boltTension: 'J.3.6', combined: 'J.3.7', bearing: 'J.3.10', spacing: 'J.3.3', edge: 'J.3.4', maxSpacing: 'J.3.5', hole: 'J.3.2',
    weldStrength: 'J.2.4', weldTable: 'Tabla J.2.4', weldMin: 'J.2.2(b)', weldMax: 'J.2.2(b)', weldLength: 'J.2.2(b)', baseMetal: 'J.4',
    tensionYield: 'J.4.1(a)', tensionRupture: 'J.4.1(b)', compression: 'J.4.4', shearYield: 'J.4.2(a)', shearRupture: 'J.4.2(b)', blockShear: 'J.4.3', blockCap: 'J.4.3', prying: 'J.3.6',
    flangeBending: 'J.10.1', webYielding: 'J.10.2', webCrippling: 'J.10.3', webBuckling: 'J.10.5', panelZone: 'J.10.6',
  },
  boltShear: (d, g, th) => { const f = nominalShearMPa(g, th); return f === null ? null : 0.75 * f * boltAreaCm2(d) * 0.1; },
  boltTension: (d, g) => 0.75 * nominalTensionMPa(g) * boltAreaCm2(d) * 0.1,
  tensionBeside(d, g, th, v) {
    const fnv = nominalShearMPa(g, th), fnt = nominalTensionMPa(g), ab = boltAreaCm2(d) * 0.1;
    if (fnv === null) return null;
    return 0.75 * ab * Math.max(0, Math.min(fnt, 1.3 * fnt - (fnt / (0.75 * fnv)) * (v / ab)));
  },
  rupture: 0.75, yielding: 0.9, compression: 0.85, weld: 0.6,
  plate: { Fy: 240, Fu: 370 }, electrode: 480,
  minimumLeg: (t) => (t <= 6 ? 3 : t <= 13 ? 5 : t <= 19 ? 6 : 8),
  maximumLeg: (t) => (t < 6 ? t : t - 2),
  minimumWeldLength: (w) => 4 * w,
  submergedThroat: (w) => (w <= 9 ? w : 0.707 * w + 3),
  minimumForce: 0,
  webCripplingFactor: { interior: 0.8, phi: 0.75 },
};

export const NBR_8800: JointProvisions = {
  id: 'nbr8800',
  clause: {
    boltShear: '6.3.3.2', boltTension: '6.3.3.1', combined: '6.3.3.4', bearing: '6.3.3.3', spacing: '6.3.9', edge: '6.3.11', maxSpacing: '6.3.10', hole: 'Tabela 14',
    weldStrength: '6.2.5', weldTable: 'Tabela 11', weldMin: '6.2.6.2.1', weldMax: '6.2.6.2.2', weldLength: '6.2.6.2.3', baseMetal: '6.5',
    tensionYield: '6.5.3-a)', tensionRupture: '6.5.3-b)', compression: '6.5.4', shearYield: '6.5.5-a)', shearRupture: '6.5.5-b)', blockShear: '6.5.6', blockCap: '6.5.6', prying: '6.3.5',
    flangeBending: '5.7.2', webYielding: '5.7.3', webCrippling: '5.7.4', webBuckling: '5.7.6', panelZone: '5.7.7',
  },
  boltShear: (d, g, th) => ((th === 'excluded' && g !== 'A307' ? 0.56 : 0.45) * NBR_FUB[g] * boltAreaCm2(d) * 0.1) / GA2,
  boltTension: (d, g) => (0.75 * NBR_FUB[g] * boltAreaCm2(d) * 0.1) / GA2,
  tensionBeside: (d, g, th, v) => NBR_8800.boltTension(d, g) * Math.sqrt(Math.max(0, 1 - (v / NBR_8800.boltShear(d, g, th)!) ** 2)),
  rupture: 1 / GA2, yielding: 1 / GA1, compression: 1 / GA1, weld: 1 / GA2,
  plate: { Fy: 250, Fu: 400 }, electrode: 485,
  minimumLeg: (_, t) => (t <= 6.3 ? 3 : t <= 12.5 ? 5 : t <= 19 ? 6 : 8),
  maximumLeg: (t) => (t < 6.3 ? t : t - 1.5),
  minimumWeldLength: (w) => Math.max(4 * w, 40),
  submergedThroat: (w) => (w <= 10 ? w : 0.707 * w + 3),
  minimumForce: 45,
  webCripplingFactor: { interior: 0.66, phi: 1 / GA1 },
};

export const jointProvisions = (id: JointCodeId = 'cirsoc301'): JointProvisions => (id === 'nbr8800' ? NBR_8800 : CIRSOC_301);
