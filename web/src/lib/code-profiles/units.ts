import { FOOT_M, LBF_KN } from '../utils/unit-atoms';

export { LBF_KN };
export const UNITS = ['-', 'kN/m2', 'kN', 'm', 'm2', 'mm', 'm/s', 'MPa', 'g', 's', 'deg', 'kg/m3', 'psf', 'lbf', 'mph'] as const;
export type Unit = typeof UNITS[number];

export const FT = FOOT_M;
export const PSF = LBF_KN / (FT * FT);
export const MPH = 0.44704;

const TO_SI: Partial<Record<Unit, { unit: Unit; factor: number }>> = {
  psf: { unit: 'kN/m2', factor: PSF },
  lbf: { unit: 'kN', factor: LBF_KN },
  mph: { unit: 'm/s', factor: MPH },
};

export const isUnit = (u: unknown): u is Unit => typeof u === 'string' && (UNITS as readonly string[]).includes(u);

/** The unit a value is stored in once loaded: the app works in SI, with bar diameters in mm and stresses in MPa. */
export const siUnitOf = (u: Unit): Unit => TO_SI[u]?.unit ?? u;

export function toSI(value: number, unit: Unit): number {
  const c = TO_SI[unit];
  return c ? value * c.factor : value;
}

const scalarUnits: Readonly<Partial<Record<string, Unit>>> = {
  'materials.steel.es': 'MPa',
  'columns.minBarDia': 'mm',
  'columns.minDim': 'mm',
  'columns.maxBarSpacing': 'mm',
  'beams.linkMaxSpacingAbs': 'mm',
  'walls.effectiveThickness': 'mm',
  'detailing.lap.min': 'mm',
  'imposed.reduction.threshold': 'm2',
  'imposed.reduction.a0': 'm2',
  'imposed.partition.min': 'kN/m2',
  'imposed.partition.exemptAbove': 'kN/m2',
  'wind.speed': 'm/s',
  'wind.density': 'kg/m3',
  'wind.profile.zMin': 'm',
  'wind.profile.zMax': 'm',
  'seismic.spectrum.tl': 's',
};

export function scalarUnit(path: string): Unit {
  return Object.hasOwn(scalarUnits, path) ? scalarUnits[path]! : '-';
}

function baseUnit(unit: Unit): { unit: Unit; factor: number } {
  if (unit === 'mm') return { unit: 'm', factor: 0.001 };
  if (unit === 'MPa') return { unit: 'kN/m2', factor: 1000 };
  return { unit: siUnitOf(unit), factor: toSI(1, unit) };
}

export function scalarMagnitude(value: number, from: Unit, to: Unit): number | undefined {
  if (from === to) return Number.isFinite(value) ? value : undefined;
  const source = baseUnit(from), target = baseUnit(to);
  if (source.unit !== target.unit) return undefined;
  const magnitude = value * (source.factor / target.factor);
  return Number.isFinite(magnitude) ? magnitude : undefined;
}
