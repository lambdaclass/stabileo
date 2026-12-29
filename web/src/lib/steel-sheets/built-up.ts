/**
 * Pairs of angles back to back, offered by the sheet when no single angle of the family passes: a
 * catalogue angle doubled across a gusset, with the properties `composeBuiltUp` gives the pair.
 */
import { familyToShape, type ProfileFamily, type SteelProfile } from '../data/steel-profiles';
import { familyByWeight } from '../engine/steel/profile-optimise';
import { composeBuiltUp } from '../engine/generators/built-up-section';
import { canCompose, findProfile, resolveProfile } from '../engine/generators/profile-resolve';

export interface PairProfile extends SteelProfile {
  pair: { part: string; gapMm: number };
}

export const isPair = (p: SteelProfile | null | undefined): p is PairProfile => !!(p as PairProfile | null | undefined)?.pair;

/** The pairs a family can be doubled into: angles only, the lightest first. */
export const pairable = (family: string): boolean => familyToShape(family as ProfileFamily) === 'L';

const cache = new Map<string, PairProfile | null>();

/** The pair of `part` back to back across `gapMm`, or null when the catalogue cannot resolve the angle or say where its centroid is. */
export function pairOf(part: string, gapMm: number): PairProfile | null {
  const key = `${part}|${gapMm}`;
  if (cache.has(key)) return cache.get(key)!;
  const single = findProfile(part);
  const resolved = resolveProfile(part);
  let out: PairProfile | null = null;
  if (single && resolved && pairable(single.family) && !canCompose(resolved, 'doubleBack')) {
    const built = composeBuiltUp(resolved.profile, 'doubleBack', gapMm / 1000);
    out = { ...single, name: built.name, h: built.h * 1000, b: built.b * 1000, a: built.a * 1e4, iy: built.iy * 1e8, iz: built.iz * 1e8, weight: single.weight * 2, pair: { part: single.name, gapMm } };
  }
  cache.set(key, out);
  return out;
}

export function pairsOf(family: ProfileFamily, gapMm: number): PairProfile[] {
  if (!pairable(family)) return [];
  return familyByWeight(family).map((p) => pairOf(p.name, gapMm)).filter((p): p is PairProfile => !!p).sort((a, b) => a.weight - b.weight);
}

/** What a search tries, in order: the family, lightest first, then its pairs when the project allows them. */
export function searchOrder(family: ProfileFamily, criteria?: { builtUp?: boolean; gapMm?: number }): SteelProfile[] {
  const singles = familyByWeight(family);
  return criteria?.builtUp && criteria.gapMm !== undefined ? [...singles, ...pairsOf(family, criteria.gapMm)] : singles;
}

/** The pair a section is, when it is two catalogue angles back to back. */
export function pairOfSection(sec: { composition?: { profileName: string; arrangement: string; gapMm: number }; declared?: boolean; drawn?: unknown; built?: unknown } | undefined): PairProfile | null {
  const c = sec?.composition;
  if (!c || c.arrangement !== 'doubleBack' || sec?.declared || sec?.drawn || sec?.built) return null;
  return pairOf(c.profileName, c.gapMm);
}
