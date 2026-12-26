import { ALL_PROFILES, familyToShape, profileByName, type SteelProfile } from '../../data/steel-profiles';

const TUBE = /^\s*(?:(HF|CF)\s*)?(RHS|SHS|CHS)\s*([\d.,\s×x*]+)$/i;
const SIDE_MM = 0.4, WALL_MM = 0.06;
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
const numbers = (s: string): number[] => (s.replace(/(\d),(\d)/g, '$1.$2').match(/\d+(?:\.\d+)?/g) ?? []).map(Number);

/** The tube of those sides and wall, by any maker's list, the European first: people name a tube by its size, and each list by its own mark. */
function tubeCalled(name: string): SteelProfile | null {
  const m = TUBE.exec(name);
  if (!m) return null;
  const shape = m[2]!.toUpperCase(), dims = numbers(m[3]!), t = dims.at(-1)!;
  if (dims.length < 2 || dims.length > 3 || (shape === 'RHS' && dims.length < 3) || (shape === 'CHS' && dims.length > 2)) return null;
  const [h, b] = dims.length === 2 ? [dims[0]!, dims[0]!] : [Math.max(dims[0]!, dims[1]!), Math.min(dims[0]!, dims[1]!)];
  const hits = ALL_PROFILES.filter((p) => familyToShape(p.family) === (shape === 'CHS' ? 'CHS' : 'RHS') && p.t !== undefined
    && near(p.t, t, WALL_MM) && near(Math.max(p.h, p.b), h, SIDE_MM) && (shape === 'CHS' || near(Math.min(p.h, p.b), b, SIDE_MM)));
  const order = m[1] ? [m[1].toUpperCase()] : ['HF', 'CF'];
  for (const make of order) { const own = hits.find((p) => p.family.startsWith(make)); if (own) return own; }
  return m[1] ? null : hits[0] ?? null;
}

/** A catalogue profile by the name people write for it. */
export const profileCalled = (name: string): SteelProfile | null => profileByName(name) ?? tubeCalled(name);

/** The catalogue's profiles closest to a name it does not have: of the same letters, or tubes of the same kind, by size. */
export function profilesLike(name: string, n = 6): string[] {
  const letters = name.toUpperCase().match(/[A-Z]+/g)?.filter((w) => w !== 'X') ?? [], dims = numbers(name);
  if (!letters.length || !dims.length) return [];
  const tube = letters.includes('CHS') ? 'CHS' : letters.includes('RHS') || letters.includes('SHS') ? 'RHS' : null;
  const kin = ALL_PROFILES.filter((p) => (tube ? familyToShape(p.family) === tube : (p.name.toUpperCase().match(/[A-Z]+/g) ?? [])[0] === letters[0]));
  const off = (p: SteelProfile) => { const own = numbers(p.name); return dims.reduce((s, d, k) => s + (own[k] ? Math.abs(Math.log(own[k]! / d)) * (k === 0 ? 2 : 1) : 1), Math.abs(own.length - dims.length)); };
  return kin.map((p) => ({ name: p.name, d: off(p) })).sort((a, b) => a.d - b.d).slice(0, n).map((x) => x.name);
}

/** "; the closest are …", for a refusal to say what there is instead. */
export const orClosest = (name: string): string => { const like = profilesLike(name); return like.length ? `; the closest in the catalogue are ${like.join(', ')}` : ''; };
