/**
 * Quantities written with their unit ("6 m", "600 cm", "12 kN/m", "4.3 kPa", "250 MPa") turned
 * into the number each field takes. Which unit a field is in comes from its name, since the same
 * dimension is not stored alike everywhere (E in MPa, area loads in kN/m²). Plain numbers pass
 * as they are; only strings are read.
 */
import { ToolRefusal } from './workspace';

type Dim = 'length' | 'force' | 'moment' | 'line' | 'area_load' | 'stress' | 'density' | 'area' | 'inertia' | 'speed' | 'angle';

/** Each unit as a factor to the field's base: m, kN, kN·m, kN/m, kN/m², MPa, kN/m³, m², m⁴, m/s, degrees. */
const UNITS: Record<Dim, Record<string, number>> = {
  length: { m: 1, mm: 1e-3, cm: 1e-2, km: 1e3, ft: 0.3048, in: 0.0254 },
  force: { kn: 1, n: 1e-3, mn: 1e3, kgf: 9.80665e-3, tf: 9.80665, t: 9.80665, kip: 4.448222, lbf: 4.448222e-3 },
  moment: { knm: 1, nm: 1e-3, tfm: 9.80665, kgfm: 9.80665e-3, kipft: 1.355818 },
  line: { 'kn/m': 1, 'n/m': 1e-3, 'kgf/m': 9.80665e-3, 'tf/m': 9.80665, 'kip/ft': 14.5939 },
  area_load: { 'kn/m2': 1, kpa: 1, pa: 1e-3, 'n/m2': 1e-3, 'kgf/m2': 9.80665e-3, 'tf/m2': 9.80665, psf: 0.04788026 },
  stress: { mpa: 1, gpa: 1e3, kpa: 1e-3, pa: 1e-6, 'n/mm2': 1, 'kgf/cm2': 0.0980665, ksi: 6.894757 },
  density: { 'kn/m3': 1, 'kgf/m3': 9.80665e-3, 'kg/m3': 9.80665e-3, 't/m3': 9.80665 },
  area: { m2: 1, cm2: 1e-4, mm2: 1e-6 },
  inertia: { m4: 1, cm4: 1e-8, mm4: 1e-12 },
  speed: { 'm/s': 1, 'km/h': 1 / 3.6 },
  angle: { deg: 1, '°': 1, rad: 180 / Math.PI },
};

const KEY_DIM: Array<[RegExp, Dim]> = [
  [/_m$|[a-z]M$|^(x|y|z|a_m|width|depth|span|height|spacing|rise|radius|baseRadius|toothSpan|dx|dy|dz)$/, 'length'],
  [/^(fx|fy|fz|p)$/, 'force'],
  [/^(mx|my|mz)$/, 'moment'],
  [/^q[xyz]?[ij]?$|^q(x|y|z)(i|j)$|^q[xyz]_end$/i, 'line'],
  [/_load$/, 'area_load'],
  [/^(e|fy|fu|g)$/, 'stress'],
  [/^rho$/, 'density'],
  [/^a$/, 'area'],
  [/^(iy|iz|j)$/, 'inertia'],
  [/_m_s$/, 'speed'],
  [/_deg$/, 'angle'],
];

/** `within`: the collection the field sits in, which settles names two kinds of field share. */
function dimOf(key: string, within: string): Dim | null {
  if (within === 'materials' && /^(e|fy|fu|g)$/.test(key)) return 'stress';
  if (within === 'loads' && /^(a|b)$/.test(key)) return 'length';
  if (within === 'sections' && key === 'a') return 'area';
  for (const [re, dim] of KEY_DIM) if (re.test(key)) return dim;
  return null;
}

const canonical = (unit: string) => unit.toLowerCase().replace(/\s+/g, '').replace(/[·*]/g, '').replace(/²/g, '2').replace(/³/g, '3').replace(/⁴/g, '4').replace(/^kn\.m$/, 'knm');

/** "12,5 kN/m" → [12.5, "kn/m"], or null when the string is not a quantity. */
function quantity(s: string): [number, string] | null {
  const m = s.trim().match(/^(-?\d+(?:[.,]\d+)?(?:e[+-]?\d+)?)\s*([a-zA-Zµ°²³⁴/·*.\s]*\d?)$/);
  if (!m) return null;
  return [Number(m[1]!.replace(',', '.')), canonical(m[2] ?? '')];
}

function convert(key: string, s: string, within: string): number | string {
  const q = quantity(s);
  if (!q) return s;
  const dim = dimOf(key, within);
  if (!dim) return s;
  const [value, unit] = q;
  if (!unit) return value;
  const factor = UNITS[dim][unit];
  if (factor === undefined) {
    throw new ToolRefusal(`"${key}" was given as "${s}": "${unit}" is not a unit of ${dim.replace('_', ' ')}.`, `Use one of ${Object.keys(UNITS[dim]).join(', ')}, or a plain number in ${Object.keys(UNITS[dim])[0]}.`);
  }
  return value * factor;
}

/** The arguments with every quantity string turned into the number its field takes. */
export function withUnits<T>(value: T, key = '', within = ''): T {
  if (typeof value === 'string') return convert(key, value, within) as T;
  if (Array.isArray(value)) return value.map((v) => withUnits(v, key, key || within)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, withUnits(v, k, within)])) as T;
  }
  return value;
}
