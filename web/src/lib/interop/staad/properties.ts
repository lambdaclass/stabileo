import { ALL_PROFILES, profileByName, type SteelProfile } from '../../data/steel-profiles';
import { resolveProfile } from '../../engine/generators/profile-resolve';
import { composeBuiltUp } from '../../engine/generators/built-up-section';
import type { XSection } from '../exchange';
import { catalogueProfile, catalogueSection, circleSection, pipeSection, propertySection, rectangleSection, RIGID_IN_SHEAR, type CatalogueTable } from '../sections';
import { isNum } from './lexer';

export const TABLES: Record<string, CatalogueTable> = {
  AMERICAN: 'american', EUROPEAN: 'european', BRITISH: 'british', INDIAN: 'indian', AUSTRALIAN: 'australian',
  JAPANESE: 'japanese', CHINESE: 'chinese',
};

function fraction(v: number): string {
  const whole = Math.floor(v + 1e-9);
  const sixteenths = Math.round((v - whole) * 16);
  if (!sixteenths) return String(whole);
  let n = sixteenths, d = 16;
  while (n % 2 === 0) { n /= 2; d /= 2; }
  return whole ? `${whole}-${n}/${d}` : `${n}/${d}`;
}

/** STAAD's American angle codes: L25254 is L2-1/2x2-1/2x1/4 (legs in tenths of an inch, thickness in sixteenths). */
export function americanAngleName(code: string): string | null {
  const m = code.match(/^L(\d{2})(\d{2})(\d{1,2})$/);
  if (!m) return null;
  return `L${fraction(Number(m[1]) / 10)}x${fraction(Number(m[2]) / 10)}x${fraction(Number(m[3]) / 16)}`;
}

/** What the table a file names is of ours: the older single words, or a database file of the newer releases (`US (AISC 2023).db3`). */
export function tableOf(name: string): CatalogueTable | null {
  if (TABLES[name]) return TABLES[name]!;
  const COUNTRY: Array<[RegExp, CatalogueTable]> = [
    [/^(US|AISC|CANADA|CANADIAN)\b/, 'american'], [/^(EUROPE|GERMAN|FRENCH|ITALIAN|SPANISH)/, 'european'], [/^(UK|BRIT|UNITED KINGDOM)/, 'british'],
    [/^INDIA/, 'indian'], [/^AUSTRALIA/, 'australian'], [/^JAPAN/, 'japanese'], [/^CHIN/, 'chinese'],
  ];
  return COUNTRY.find(([re]) => re.test(name))?.[1] ?? null;
}

/** The ways a `TABLE` property uses a profile. */
export const TABLE_KINDS = new Set(['ST', 'RA', 'D', 'LD', 'SD', 'SA', 'T', 'CM', 'TC', 'BC', 'TB', 'FR']);

/** A Canadian name in millimetres as the same rolled shape's in inches: L44X44X4.8 is L1-3/4x1-3/4x3/16, W310X39 is W12x26. */
export function canadianAliases(code: string): string[] {
  const angle = code.match(/^L(\d+)X(\d+)X(\d+(?:\.\d+)?)$/);
  if (angle) {
    const [a, b, t] = angle.slice(1).map((v) => Number(v) / 25.4) as [number, number, number];
    const leg = (v: number) => Math.round(v * 4) / 4, thick = Math.round(t * 16) / 16;
    if (Math.min(a, b) < 0.7 || Math.abs(leg(a) - a) > 0.05 || Math.abs(leg(b) - b) > 0.05 || Math.abs(thick - t) > 0.012) return [];
    return [`L${fraction(leg(a))}x${fraction(leg(b))}x${fraction(thick)}`];
  }
  const rolled = code.match(/^(W|S|C|MC|HP|M)(\d+)X(\d+(?:\.\d+)?)$/);
  if (!rolled || Number(rolled[2]) < 75) return [];
  const depth = Math.round(Number(rolled[2]) / 25.4), mass = Number(rolled[3]);
  const hits = ALL_PROFILES.map((p) => p.name.match(new RegExp(`^AISC (${rolled[1]}${depth}x(\\d+(?:\\.\\d+)?))$`)))
    .filter((m) => m && Math.abs(Number(m[2]) * 1.48816 - mass) <= Math.max(0.55, 0.006 * mass));
  return hits.length === 1 ? [hits[0]![1]!] : [];
}

const pad3 = (v: string) => Number(v).toFixed(3);

/** STAAD's American names for round and rectangular HSS and pipes, as the catalogue names them. */
export function americanAliases(code: string): string[] {
  const out: string[] = [];
  const angle = americanAngleName(code);
  if (angle) out.push(angle);
  const round = code.match(/^HSSP?(\d+(?:\.\d+)?)X(\d*\.\d+)$/);
  if (round) out.push(`HSS${round[1]}x${round[2]}`, `HSS${pad3(round[1]!)}x${pad3(round[2]!)}`, `HSS${round[1]}x${pad3(round[2]!)}`);
  const rect = code.match(/^HSST?(\d+(?:\.\d+)?)X(\d+(?:\.\d+)?)X(\d*\.\d+)$/);
  if (rect) out.push(`HSS${rect[1]}x${rect[2]}x${fraction(Number(rect[3]))}`);
  const pipe = code.match(/^PIP(S|X|XX|D)(\d+)$/);
  if (pipe) out.push(`Pipe${fraction(Number(pipe[2]) / 10)}${({ S: 'STD', X: 'XS', XX: 'XXS', D: 'XXS' } as Record<string, string>)[pipe[1]!]}`);
  return out;
}

let AMERICAN_KEYS: Array<[string, SteelProfile]> | null = null;

/** STAAD writes some American shapes by a shortened weight (C6X8 for C6x8.2): the one profile whose name starts so. */
function americanByPrefix(name: string): SteelProfile | null {
  AMERICAN_KEYS ??= ALL_PROFILES.filter((p) => p.name.startsWith('AISC ')).map((p) => [p.name.slice(5).toLowerCase(), p]);
  const want = name.toLowerCase();
  const hits = AMERICAN_KEYS.filter(([k]) => k.startsWith(want) && /^\.\d/.test(k.slice(want.length)));
  return hits.length === 1 ? hits[0]![1] : null;
}

export interface Resolved { section: XSection | null; note?: { code: string; params: Record<string, string | number> } }

type Part = Parameters<typeof composeBuiltUp>[0];

/** An angle from its legs and thickness, metres, its fillets left out: `h` upright, `b` lying. */
function angleOf(name: string, h: number, b: number, t: number): Part {
  const parts = [{ w: t, d: h, y: t / 2, z: h / 2 }, { w: b - t, d: t, y: (b + t) / 2, z: t / 2 }];
  const a = parts.reduce((s, r) => s + r.w * r.d, 0);
  const y = parts.reduce((s, r) => s + r.w * r.d * r.y, 0) / a, z = parts.reduce((s, r) => s + r.w * r.d * r.z, 0) / a;
  const sum = (f: (r: (typeof parts)[number]) => number) => parts.reduce((s, r) => s + f(r), 0);
  return {
    name, a, j: ((h + b - t) * t ** 3) / 3,
    iy: sum((r) => (r.w * r.d ** 3) / 12 + r.w * r.d * (r.z - z) ** 2),
    iz: sum((r) => (r.d * r.w ** 3) / 12 + r.w * r.d * (r.y - y) ** 2),
    iyz: sum((r) => r.w * r.d * (r.y - y) * (r.z - z)),
    extent: { yMin: -y, yMax: b - y, zMin: -z, zMax: h - z },
  };
}

/** The part a built-up section places: the catalogue's properties about a centroid that is where the shape has it. */
function partOf(p: SteelProfile): Part | null {
  const r = resolveProfile(p.name);
  if (!r) return null;
  const thin = p.t ?? p.tw;
  const j = r.profile.j ?? (thin ? (r.profile.a * (thin / 1000) ** 2) / 3 : null);
  if (r.centroidKnown) return { ...r.profile, j };
  const h = p.h / 1000, b = p.b / 1000;
  if (/L$/.test(p.family) && p.t) {
    const drawn = angleOf(p.name, h, b, p.t / 1000);
    return { ...r.profile, j, iyz: drawn.iyz, extent: drawn.extent };
  }
  if (p.tw && p.tf) {
    const tw = p.tw / 1000, tf = p.tf / 1000, web = (h - 2 * tf) * tw, flanges = 2 * b * tf;
    const y = (web * tw / 2 + flanges * b / 2) / (web + flanges);
    return { ...r.profile, j, extent: { yMin: -y, yMax: b - y, zMin: -h / 2, zMax: h / 2 } };
  }
  return null;
}

const legsSwapped = (p: Part): Part => ({
  ...p, iy: p.iz, iz: p.iy,
  extent: { yMin: p.extent.zMin, yMax: p.extent.zMax, zMin: p.extent.yMin, zMax: p.extent.yMax },
});

/** Two angles heel to heel in opposite corners, their inertias about the axes along the legs. */
function starAngles(id: string, p: Part, gap: number): XSection {
  const dy = gap / 2 - p.extent.yMin, dz = gap / 2 - p.extent.zMin;
  return {
    id, name: `2x ${p.name} star${gap ? ` SP ${Math.round(gap * 1000)}` : ''}`, shape: 'generic',
    a: 2 * p.a, iy: 2 * (p.iy + p.a * dz * dz), iz: 2 * (p.iz + p.a * dy * dy), ...(p.j !== null ? { j: 2 * p.j } : {}),
    b: 2 * (p.extent.yMax - p.extent.yMin) + gap, h: 2 * (p.extent.zMax - p.extent.zMin) + gap,
  };
}

/** D, LD and SD back to back, SA in a star; null for any other use. */
function doubleSection(id: string, kind: string, p: Part, gap: number, catalogue?: string): XSection | null {
  if (kind === 'SA') return starAngles(id, p, gap);
  if (kind !== 'D' && kind !== 'LD' && kind !== 'SD') return null;
  const e = p.extent, turned = kind === 'SD' && Math.abs(e.yMax - e.yMin - (e.zMax - e.zMin)) > 1e-6;
  const b = composeBuiltUp(turned ? legsSwapped(p) : p, 'doubleBack', gap);
  return {
    id, name: `2x ${p.name}${turned ? ' SLBB' : ''}${gap ? ` SP ${Math.round(gap * 1000)}` : ''}`, shape: 'generic', a: b.a, iy: b.iy, iz: b.iz,
    ...(b.j !== null ? { j: b.j } : {}), b: b.b, h: b.h,
    ...(turned || !catalogue ? {} : { composition: { profile: catalogue, arrangement: 'doubleBack', gap } }),
  };
}

/** A `TABLE` property: ST single, D/LD/SD doubled back to back with the `SP` gap, SA in a star, anything else refused. */
export function tableSection(id: string, kind: string, name: string, table: CatalogueTable, gap: number): Resolved {
  let p = catalogueProfile(name, table);
  let note: Resolved['note'];
  if (!p && table === 'american') {
    for (const alias of [...americanAliases(name), ...canadianAliases(name)]) {
      p = profileByName(`AISC ${alias}`);
      if (p) break;
    }
    if (!p) {
      p = americanByPrefix(name);
      if (p) note = { code: 'staad.profileByPrefix', params: { name, profile: p.name } };
    }
  }
  if (!p && table === 'chinese') {
    const h = name.match(/^H[WMNP](\d+)X(\d+)$/);
    const hits = h ? ALL_PROFILES.filter((q) => q.family === 'GBH' && q.name.toUpperCase().startsWith(`H${h[1]}X${h[2]}X`)) : [];
    if (hits.length) {
      p = hits[0]!;
      note = { code: 'staad.profileByNominal', params: { name, profile: p.name } };
    }
  }
  if (!p) {
    const legs = name.match(/^L(\d+)X(\d+)X(\d+(?:\.\d+)?)$/)?.slice(1).map((v) => Number(v) / 1000) as [number, number, number] | undefined;
    if (legs && Math.min(legs[0], legs[1]) >= 0.019 && legs[2] < Math.min(legs[0], legs[1]) / 2) {
      const part = angleOf(name, ...legs);
      const note = { code: 'staad.profileByNominal', params: { name, profile: `L ${legs.map((v) => Number((v * 1000).toFixed(2))).join('x')} mm` } };
      if (kind === 'ST') return { section: { id, name, shape: 'L', a: part.a, iy: part.iy, iz: part.iz, j: part.j!, h: legs[0], b: legs[1], t: legs[2] }, note };
      const doubled = doubleSection(id, kind, part, gap);
      if (doubled) return { section: doubled, note };
    }
    return { section: null, note: { code: 'staad.profileUnknown', params: { name } } };
  }
  if (kind === 'ST') return { section: catalogueSection(id, p), note };
  const part = partOf(p);
  const doubled = part && doubleSection(id, kind, part, gap, p.name);
  if (doubled) return { section: doubled, note: kind === 'SA' ? { code: 'staad.starAngles', params: { name } } : note };
  return { section: null, note: { code: 'staad.tableKindUnsupported', params: { kind, name } } };
}

/** The section with the shear areas its file declares, m²: STAAD leaves shear deformation out of a plane whose area is zero. */
function withShear(s: XSection, ay = 0, az = 0): XSection {
  if (!(ay > 0) && !(az > 0)) return s;
  return { ...s, asy: ay > 0 ? ay : RIGID_IN_SHEAR * s.a, asz: az > 0 ? az : RIGID_IN_SHEAR * s.a };
}

/** A `PRIS` property from its keyword and value pairs, already in metres. */
export function prismaticSection(id: string, kv: Map<string, number>): Resolved {
  const yd = kv.get('YD'), zd = kv.get('ZD');
  if (kv.has('YB') || kv.has('ZB')) return { section: null, note: { code: 'staad.prismaticTee', params: {} } };
  if (kv.has('AX') && kv.has('IZ')) {
    const iz = kv.get('IZ')!, iy = kv.get('IY') ?? iz;
    return { section: withShear(propertySection(id, `PRIS AX ${round(kv.get('AX')!)}`, { a: kv.get('AX')!, iy: iz, iz: iy, j: kv.get('IX'), b: zd, h: yd }), kv.get('AY'), kv.get('AZ')) };
  }
  if (yd !== undefined && zd !== undefined) return { section: withShear(rectangleSection(id, zd, yd), kv.get('AY'), kv.get('AZ')) };
  if (yd !== undefined) return { section: withShear(circleSection(id, yd), kv.get('AY'), kv.get('AZ')) };
  return { section: null, note: { code: 'staad.prismaticIncomplete', params: {} } };
}

const USER_TABLE_COUNTS: Record<string, number> = { 'WIDE FLANGE': 10, PIPE: 4, TUBE: 9, CHANNEL: 11, PRISMATIC: 8 };

/** The number of values a user-table row of this type holds, or null for a type not read. */
export const userTableCount = (type: string) => USER_TABLE_COUNTS[type] ?? null;

/** A user-table row as a section, values in STAAD's order and already in SI. */
export function userTableSection(id: string, type: string, name: string, v: number[]): XSection | null {
  switch (type) {
    case 'WIDE FLANGE': {
      const [ax, d, tw, wf, tf, iz, iy, ix, ay, az] = v as [number, number, number, number, number, number, number, number, number, number];
      return withShear({ id, name, shape: 'I', a: ax, iy: iz, iz: iy, j: ix, h: d, b: wf, tw, tf }, ay, az);
    }
    case 'PIPE': {
      const [od, idia, ay, az] = v as [number, number, number, number];
      return withShear(pipeSection(id, od, (od - idia) / 2, name), ay, az);
    }
    case 'TUBE': {
      const [ax, d, wf, tf, iz, iy, ix, ay, az] = v as [number, number, number, number, number, number, number, number, number];
      return withShear({ id, name, shape: 'RHS', a: ax, iy: iz, iz: iy, j: ix, h: d, b: wf, t: tf }, ay, az);
    }
    case 'CHANNEL': {
      const [ax, d, tw, wf, tf, iz, iy, ix, , ay, az] = v as [number, number, number, number, number, number, number, number, number, number, number];
      return withShear({ id, name, shape: 'U', a: ax, iy: iz, iz: iy, j: ix, h: d, b: wf, tw, tf }, ay, az);
    }
    case 'PRISMATIC': {
      const [ax, iz, iy, ix, ay, az, yd, zd] = v as number[];
      return withShear(propertySection(id, name, { a: ax!, iy: iz!, iz: iy!, j: ix, b: zd || undefined, h: yd || undefined }), ay, az);
    }
  }
  return null;
}

/** Keyword and value pairs (`YD 0.3 ZD 0.2`), each value scaled by the power of length its key carries. */
export function pairs(words: string[], L: number): Map<string, number> {
  const POWER: Record<string, number> = { AX: 2, AY: 2, AZ: 2, IX: 4, IY: 4, IZ: 4, YD: 1, ZD: 1, YB: 1, ZB: 1 };
  const kv = new Map<string, number>();
  for (let k = 0; k + 1 < words.length; k++) {
    if (POWER[words[k]!] !== undefined && isNum(words[k + 1])) { kv.set(words[k]!, Number(words[k + 1]) * L ** POWER[words[k]!]!); k++; }
  }
  return kv;
}

const round = (v: number) => Number(v.toPrecision(4));
