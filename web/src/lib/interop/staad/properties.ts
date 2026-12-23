import { ALL_PROFILES, profileByName, type SteelProfile } from '../../data/steel-profiles';
import { resolveProfile } from '../../engine/generators/profile-resolve';
import { composeBuiltUp } from '../../engine/generators/built-up-section';
import type { XSection } from '../exchange';
import { catalogueProfile, catalogueSection, circleSection, pipeSection, propertySection, rectangleSection, type CatalogueTable } from '../sections';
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

/** A `TABLE` property: ST single, D/LD/SD doubled back to back with the `SP` gap, anything else refused. */
export function tableSection(id: string, kind: string, name: string, table: CatalogueTable, gap: number): Resolved {
  let p = catalogueProfile(name, table);
  let note: Resolved['note'];
  if (!p && table === 'american') {
    for (const alias of americanAliases(name)) {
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
  if (!p) return { section: null, note: { code: 'staad.profileUnknown', params: { name } } };
  if (kind === 'ST') return { section: catalogueSection(id, p), note };
  if (kind === 'D' || kind === 'LD' || kind === 'SD') {
    const r = resolveProfile(p.name);
    if (!r) return { section: null, note: { code: 'staad.profileUnknown', params: { name } } };
    const b = composeBuiltUp(r.profile, 'doubleBack', gap);
    const unequal = Math.abs(p.h - p.b) > 1e-6 && (p.family.endsWith('L') || p.family === 'L');
    return {
      section: {
        id, name: `2x ${p.name}${gap ? ` SP ${Math.round(gap * 1000)}` : ''}`, shape: 'generic', a: b.a, iy: b.iy, iz: b.iz,
        ...(b.j !== null ? { j: b.j } : {}), b: b.b, h: b.h, composition: { profile: p.name, arrangement: 'doubleBack', gap },
      },
      note: kind === 'SD' && unequal ? { code: 'staad.shortLegsBack', params: { name } } : note,
    };
  }
  return { section: null, note: { code: 'staad.tableKindUnsupported', params: { kind, name } } };
}

/** A `PRIS` property from its keyword and value pairs, already in metres. */
export function prismaticSection(id: string, kv: Map<string, number>): Resolved {
  const yd = kv.get('YD'), zd = kv.get('ZD');
  if (kv.has('YB') || kv.has('ZB')) return { section: null, note: { code: 'staad.prismaticTee', params: {} } };
  if (kv.has('AX') && kv.has('IZ')) {
    const iz = kv.get('IZ')!, iy = kv.get('IY') ?? iz;
    return { section: propertySection(id, `PRIS AX ${round(kv.get('AX')!)}`, { a: kv.get('AX')!, iy: iz, iz: iy, j: kv.get('IX'), b: zd, h: yd }) };
  }
  if (yd !== undefined && zd !== undefined) return { section: rectangleSection(id, zd, yd) };
  if (yd !== undefined) return { section: circleSection(id, yd) };
  return { section: null, note: { code: 'staad.prismaticIncomplete', params: {} } };
}

const USER_TABLE_COUNTS: Record<string, number> = { 'WIDE FLANGE': 10, PIPE: 4, TUBE: 9, CHANNEL: 11, PRISMATIC: 10 };

/** The number of values a user-table row of this type holds, or null for a type not read. */
export const userTableCount = (type: string) => USER_TABLE_COUNTS[type] ?? null;

/** A user-table row as a section, values in STAAD's order and already in SI. */
export function userTableSection(id: string, type: string, name: string, v: number[]): XSection | null {
  switch (type) {
    case 'WIDE FLANGE': {
      const [ax, d, tw, wf, tf, iz, iy, ix] = v as [number, number, number, number, number, number, number, number];
      return { id, name, shape: 'I', a: ax, iy: iz, iz: iy, j: ix, h: d, b: wf, tw, tf };
    }
    case 'PIPE': {
      const [od, idia] = v as [number, number];
      return pipeSection(id, od, (od - idia) / 2, name);
    }
    case 'TUBE': {
      const [ax, d, wf, tf, iz, iy, ix] = v as [number, number, number, number, number, number, number];
      return { id, name, shape: 'RHS', a: ax, iy: iz, iz: iy, j: ix, h: d, b: wf, t: tf };
    }
    case 'CHANNEL': {
      const [ax, d, tw, wf, tf, iz, iy, ix] = v as [number, number, number, number, number, number, number, number];
      return { id, name, shape: 'U', a: ax, iy: iz, iz: iy, j: ix, h: d, b: wf, tw, tf };
    }
    case 'PRISMATIC': {
      const [ax, ix, iy, iz, , , yd, zd] = v as number[];
      return propertySection(id, name, { a: ax!, iy: iz!, iz: iy!, j: ix, b: zd || undefined, h: yd || undefined });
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
