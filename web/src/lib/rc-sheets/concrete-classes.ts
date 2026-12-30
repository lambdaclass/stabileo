/**
 * The concrete classes each code names, by their specified strength, MPa: what an alternative of
 * a stronger concrete is chosen among. CIRSOC 201-2025's H-classes (§19.2), EN 1992-1-1's Table
 * 3.1 (cylinder/cube), TS 500's Table 3.1 and, for ACI 318-19, which names none, the strengths
 * specified in psi in steps of 1000 psi.
 */
import { CONCRETE, type ConcreteGrade } from '../data/non-metal-grades';
import { concreteFc } from '../model/design-data';
import { ec2SetOf } from './ec2/basis';
import { tcvnMat } from './tcvn5574/basis';
import type { SheetCode } from './types';

export interface ConcreteClass { fc: number; name: string; cube?: number }

const EN: ConcreteClass[] = ([[12, 15], [16, 20], [20, 25], [25, 30], [30, 37], [35, 45], [40, 50], [45, 55], [50, 60], [55, 67], [60, 75], [70, 85], [80, 95], [90, 105]] as const)
  .map(([fc, cube]) => ({ fc, cube, name: `C${fc}/${cube}` }));

const CLASSES: Record<SheetCode, ConcreteClass[]> = {
  'cirsoc201-2025': [20, 25, 30, 35, 40, 45, 50, 60].map((fc) => ({ fc, name: `H-${fc}` })),
  'aci318-19': [3000, 4000, 5000, 6000, 7000, 8000].map((psi) => ({ fc: Math.round(psi * 0.00689476 * 10) / 10, name: `f'c ${psi} psi` })),
  'en1992-1-1': EN,
  'bs-en1992-1-1': EN,
  'ce2021-concrete': EN.filter((k) => k.fc >= 25).map((k) => ({ ...k, name: `HA-${k.fc}` })),
  'ntc2018-concrete': [...EN.filter((k) => k.fc >= 16), { fc: 28, cube: 35, name: 'C28/35' }, { fc: 32, cube: 40, name: 'C32/40' }].sort((a, b) => a.fc - b.fc),
  'ts500-2000': [16, 18, 20, 25, 30, 35, 40, 45, 50].map((fc) => ({ fc, name: `C${fc}` })),
  'is456-2000': [20, 25, 30, 35, 40, 45, 50, 55, 60].map((fc) => ({ fc, name: `M${fc}` })),
  'nbr6118-2023': [20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90].map((fc) => ({ fc, name: `C${fc}` })),
  'tcvn5574-2018': [15, 20, 25, 30, 35, 40, 45, 50, 55, 60].map((fc) => ({ fc, name: `B${fc}` })),
  'nsr10-c-2010': [21, 24, 28, 35, 42, 49, 56].map((fc) => ({ fc, name: `f'c ${fc} MPa` })),
  'ds60-2011': [20, 25, 30, 35, 40, 45, 50, 55, 60].map((fc) => ({ fc, name: `G${fc}` })),
  'ntc-concreto-2023': [250, 300, 350, 400, 450, 500, 600, 700].map((kg) => ({ fc: kg / 10, name: `f'c ${kg} kg/cm²` })),
  'bnbc2020-concrete': [17, 20, 25, 30, 35, 40, 45, 50].map((fc) => ({ fc, name: `f'c ${fc} MPa` })),
  'sni2847-2019': [17, 20, 25, 30, 35, 40, 45, 50].map((fc) => ({ fc, name: `f'c ${fc} MPa` })),
  'e060-2009': [175, 210, 245, 280, 350, 420].map((kg) => ({ fc: kg / 10, name: `f'c ${kg} kg/cm²` })),
};

const CUBE_REGION: Partial<Record<SheetCode, string>> = { 'is456-2000': 'IN', 'tcvn5574-2018': 'VN' };
const CUBE_GRADES = new Map(CONCRETE.filter((g) => g.fckCube).map((g) => [g.id, g]));

/** The strength `code` names a concrete by, MPa: a grade stores its cylinder strength, and the classes of IS 456 and TCVN 5574 are cube strengths. */
export function sheetStrength(code: SheetCode, m: { fc?: number; fy?: number; gradeId?: string } | undefined): number | undefined {
  const fc = concreteFc(m), grade = CUBE_REGION[code] && m?.gradeId ? CUBE_GRADES.get(m.gradeId) : undefined;
  return grade && fc !== undefined && Math.abs(grade.fck - fc) < 0.05 ? grade.fckCube : fc;
}

/** The catalogue's grade of a class of `code`, where the code names its classes by cube strength. */
export const cubeGradeOf = (code: SheetCode, cls: number): ConcreteGrade | undefined =>
  CONCRETE.find((g) => g.region === CUBE_REGION[code] && Math.abs((g.fckCube ?? 0) - cls) < 0.05);

export const concreteClasses = (code: SheetCode): readonly ConcreteClass[] => CLASSES[code];

/** The class of `code` with that strength, or a name for it when the code names none. */
export function concreteClassOf(code: SheetCode, fc: number): ConcreteClass {
  return CLASSES[code].find((k) => Math.abs(k.fc - fc) < 0.05) ?? { fc, name: `f'c ${Math.round(fc * 10) / 10} MPa` };
}

/** The modulus a new material of that class takes, MPa: EN 1992-1-1 Table 3.1 from fcm, TS 500 3250·√fck + 14000, else 4700·√f'c (§19.2.2.1). */
export function concreteModulus(code: SheetCode, fc: number): number {
  if (ec2SetOf(code)) return Math.round(22000 * ((fc + 8) / 10) ** 0.3);
  if (code === 'ts500-2000') return Math.round(3250 * Math.sqrt(fc) + 14000);
  if (code === 'is456-2000') return Math.round(5000 * Math.sqrt(fc));
  if (code === 'nbr6118-2023') return Math.round(Math.min(1, 0.8 + 0.2 * fc / 80) * (fc <= 50 ? 5600 * Math.sqrt(fc) : 21500 * (fc / 10 + 1.25) ** (1 / 3)));
  if (code === 'tcvn5574-2018') return Math.round(tcvnMat({ fc, fy: 400 }).eb);
  return Math.round(4700 * Math.sqrt(fc));
}

/** The strongest concrete an alternative proposes when the project states none, MPa. */
export const DEFAULT_FC_MAX = 50;
