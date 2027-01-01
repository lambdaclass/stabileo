/**
 * Quantities written with their unit ("6 m", "600 cm", "12 kN/m", "4.3 kPa", "250 MPa") turned
 * into the number each field takes. Which unit a field is in comes from its name, since the same
 * dimension is not stored alike everywhere (E in MPa, area loads in kN/m²). Plain numbers pass
 * as they are; only strings are read.
 */
import { FOOT_M as FT, INCH_M as IN, LBF_KN as LBF, TF_KN } from '../utils/unit-atoms';
import { MPH } from '../code-profiles/units';
import { ToolRefusal } from './refusal';

type Dim = 'length' | 'force' | 'moment' | 'line' | 'area_load' | 'stress' | 'density' | 'area' | 'inertia' | 'speed' | 'angle' | 'rotation' | 'stiffness' | 'rotational_stiffness' | 'temperature';

const KGF = TF_KN / 1000;

/** Each unit as a factor to the field's base: m, kN, kN·m, kN/m, kN/m², MPa, kN/m³, m², m⁴, m/s, degrees, rad, kN/m, kN·m/rad, °C. */
const UNITS: Record<Dim, Record<string, number>> = {
  length: { m: 1, mm: 1e-3, cm: 1e-2, km: 1e3, ft: FT, "'": FT, in: IN, '"': IN },
  force: { kn: 1, n: 1e-3, mn: 1e3, kgf: KGF, tf: 1e3 * KGF, t: 1e3 * KGF, kip: 1e3 * LBF, kips: 1e3 * LBF, lbf: LBF, lb: LBF, lbs: LBF },
  moment: { knm: 1, nm: 1e-3, mnm: 1e3, knmm: 1e-3, kncm: 1e-2, tfm: 1e3 * KGF, tm: 1e3 * KGF, kgfm: KGF, kipft: 1e3 * LBF * FT, kft: 1e3 * LBF * FT, kipin: 1e3 * LBF * IN, lbft: LBF * FT, lbfft: LBF * FT, lbin: LBF * IN, lbfin: LBF * IN },
  line: { 'kn/m': 1, 'n/m': 1e-3, 'n/mm': 1, 'mn/m': 1e3, 'kgf/m': KGF, 'kg/m': KGF, 'tf/m': 1e3 * KGF, 't/m': 1e3 * KGF, 'kip/ft': 1e3 * LBF / FT, klf: 1e3 * LBF / FT, 'lb/ft': LBF / FT, 'lbf/ft': LBF / FT, plf: LBF / FT },
  area_load: { 'kn/m2': 1, kpa: 1, pa: 1e-3, 'n/m2': 1e-3, 'kgf/m2': KGF, 'kg/m2': KGF, 'tf/m2': 1e3 * KGF, 't/m2': 1e3 * KGF, psf: LBF / FT ** 2, ksf: 1e3 * LBF / FT ** 2 },
  stress: { mpa: 1, gpa: 1e3, kpa: 1e-3, pa: 1e-6, 'n/mm2': 1, 'kn/mm2': 1e3, 'kn/cm2': 10, 'kn/m2': 1e-3, 'kgf/cm2': 10 * KGF, 'kg/cm2': 10 * KGF, ksi: 1e-3 * 1e3 * LBF / IN ** 2, psi: 1e-3 * LBF / IN ** 2 },
  density: { 'kn/m3': 1, 'kgf/m3': KGF, 'kg/m3': KGF, 't/m3': 1e3 * KGF, 'g/cm3': 1e3 * KGF, pcf: LBF / FT ** 3, 'lb/ft3': LBF / FT ** 3 },
  area: { m2: 1, cm2: 1e-4, mm2: 1e-6, in2: IN ** 2, ft2: FT ** 2 },
  inertia: { m4: 1, cm4: 1e-8, mm4: 1e-12, in4: IN ** 4, ft4: FT ** 4 },
  speed: { 'm/s': 1, 'km/h': 1 / 3.6, mph: MPH, 'ft/s': FT },
  angle: { deg: 1, '°': 1, degrees: 1, rad: 180 / Math.PI },
  rotation: { rad: 1, mrad: 1e-3, deg: Math.PI / 180, '°': Math.PI / 180 },
  stiffness: { 'kn/m': 1, 'n/m': 1e-3, 'kn/mm': 1e3, 'n/mm': 1, 'mn/m': 1e3, 'kn/cm': 100, 'tf/m': 1e3 * KGF, 't/m': 1e3 * KGF, 'kgf/cm': 100 * KGF, 'kip/in': 1e3 * LBF / IN, 'kip/ft': 1e3 * LBF / FT, 'lb/in': LBF / IN },
  rotational_stiffness: { 'knm/rad': 1, 'mnm/rad': 1e3, 'nm/rad': 1e-3, knm: 1, 'tfm/rad': 1e3 * KGF, 'kipft/rad': 1e3 * LBF * FT, 'kipin/rad': 1e3 * LBF * IN },
  temperature: { '°c': 1, c: 1, k: 1, '°f': 5 / 9, f: 5 / 9 },
};

const KEY_DIM: Array<[RegExp, Dim]> = [
  [/_m$|[a-z]M$|^(x|y|z|a_m|width|depth|span|height|spacing|rise|radius|baseRadius|toothSpan|dx|dy|dz)$/, 'length'],
  [/^(fx|fy|fz|p|p[xyz])$/, 'force'],
  [/^dr[xyz]$/, 'rotation'],
  [/^k[xyz]$/, 'stiffness'],
  [/^kr[xyz]$/, 'rotational_stiffness'],
  [/^dt/, 'temperature'],
  [/^(mx|my|mz)$/, 'moment'],
  [/^q[xyz]?[ij]?$|^q(x|y|z)(i|j)$|^q[xyz]_end$/i, 'line'],
  [/_load$/, 'area_load'],
  [/^(e|fy|fu|g)$/, 'stress'],
  [/^(rho|ks)$/, 'density'],
  [/^a$/, 'area'],
  [/^(iy|iz|j)$/, 'inertia'],
  [/_m_s$/, 'speed'],
  [/_deg$/, 'angle'],
];

const AREA_LOAD_LISTS = new Set(['add_area_loads', 'add_loads', 'plate_loads']);

/** `within`: the collection the field sits in, which settles names two kinds of field share. */
function dimOf(key: string, within: string): Dim | null {
  if (within === 'materials' && /^(e|fy|fu|g)$/.test(key)) return 'stress';
  if (within === 'loads' && /^(a|b)$/.test(key)) return 'length';
  if (within === 'sections' && key === 'a') return 'area';
  if (key === 'q' && AREA_LOAD_LISTS.has(within)) return 'area_load';
  for (const [re, dim] of KEY_DIM) if (re.test(key)) return dim;
  return null;
}

const canonical = (unit: string) => unit.toLowerCase().replace(/[\s·*⋅×]+/g, '').replace(/[’′]/g, "'").replace(/[”″]/g, '"').replace(/\^/g, '').replace(/²/g, '2').replace(/³/g, '3').replace(/⁴/g, '4').replace(/^([a-z]+)[.-](?=[a-z])/, '$1').replace(/^metros?$|^met(er|re)s?$/, 'm').replace(/^feet$|^foot$/, 'ft').replace(/^inch(es)?$/, 'in');

const NUMBER = String.raw`[-+−]?(?:\d+(?:[.,]\d+)*|\.\d+)(?:e[-+]?\d+)?`;
const QUANTITY = new RegExp(String.raw`^(${NUMBER})\s*([a-zA-Zµ°²³⁴/·⋅×*.^\s'"’′”″-]*\d?(?:/[a-zA-Z]+)?)$`, 'i');
const FEET_INCHES = /^([-+−]?)(\d+(?:\.\d+)?)\s*(?:'|’|′|ft)\s*-?\s*(\d+(?:\.\d+)?)(?:\s+(\d+)\/(\d+))?\s*(?:"|”|″|in)$/i;

/** "1,200" is twelve hundred to some and one point two to others: a separator is read only when it can mean one thing. */
function readNumber(text: string, whole: string): number {
  const s = text.replace('−', '-');
  const [body, exponent = ''] = s.split(/(?=e)/i) as [string, string?];
  const commas = (body.match(/,/g) ?? []).length, dots = (body.match(/\./g) ?? []).length;
  const ambiguous = () => new ToolRefusal(`"${whole}" can be read in two ways (thousands or decimals).`, 'Write the number without thousands separators and with a point for decimals, e.g. "1200 kN" or "1.2 kN".');
  if (commas && dots) {
    const decimal = body.lastIndexOf(',') > body.lastIndexOf('.') ? ',' : '.';
    const thousands = decimal === ',' ? '.' : ',';
    const [int, ...rest] = body.split(decimal);
    if (rest.length !== 1 || !/^[-+]?\d{1,3}([.,]\d{3})+$/.test(int!) || rest[0]!.includes(thousands)) throw ambiguous();
    return Number(`${int!.split(thousands).join('')}.${rest[0]}${exponent}`);
  }
  if (commas > 1 || dots > 1) {
    const sep = commas > 1 ? ',' : '.';
    if (!new RegExp(`^[-+]?\\d{1,3}(\\${sep}\\d{3})+$`).test(body)) throw ambiguous();
    return Number(`${body.split(sep).join('')}${exponent}`);
  }
  if (commas === 1 && /^[-+]?[1-9]\d{0,2},\d{3}$/.test(body)) throw ambiguous();
  return Number(`${body.replace(',', '.')}${exponent}`);
}

function quantity(s: string): [number, string] | null {
  const text = s.trim();
  const fi = text.match(FEET_INCHES);
  if (fi) return [(fi[1] === '-' || fi[1] === '−' ? -1 : 1) * (Number(fi[2]) + (Number(fi[3]) + (fi[4] ? Number(fi[4]) / Number(fi[5]) : 0)) / 12), 'ft'];
  const m = text.match(QUANTITY);
  if (!m) return null;
  return [readNumber(m[1]!, text), canonical(m[2] ?? '')];
}

/** A quantity as the number of the unit `dim` is kept in, for a value whose field says nothing of its kind. */
export function inUnitOf(s: string, dim: Dim): number {
  const q = quantity(s);
  if (!q) throw new ToolRefusal(`"${s}" is not a quantity.`, 'Write a number, or a number and its unit: "54 kN·m".');
  if (!q[1]) return q[0];
  const factor = UNITS[dim][q[1]];
  if (factor === undefined) throw new ToolRefusal(`"${s}": "${q[1]}" is not a unit of ${dim.replace(/_/g, ' ')}.`, `Use one of ${Object.keys(UNITS[dim]).join(', ')}.`);
  return q[0] * factor;
}

function convert(key: string, s: string, within: string): number | string {
  const dim = dimOf(key, within);
  if (!dim) return s;
  const q = quantity(s);
  if (!q) return s;
  const [value, unit] = q;
  if (!unit) return value;
  const factor = UNITS[dim][unit];
  if (factor === undefined) {
    throw new ToolRefusal(`"${key}" was given as "${s}": "${unit}" is not a unit of ${dim.replace(/_/g, ' ')}.`, `Use one of ${Object.keys(UNITS[dim]).join(', ')}, or a plain number in ${Object.keys(UNITS[dim])[0]}.`);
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
