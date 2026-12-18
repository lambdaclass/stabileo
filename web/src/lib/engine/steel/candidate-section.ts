import type { Section } from '../../store/model.svelte';
import { resolveOnCreate } from '../../store/canonical-sections';
import { profileToSectionFull, type SteelProfile } from '../../data/steel-profiles';
import { isPair } from '../../steel-sheets/built-up';
import { toSectionFields } from '../../section/section-choice';

export function profileFields(p: SteelProfile) {
  if (isPair(p)) {
    const f = toSectionFields({ kind: 'standard', spec: { profileName: p.pair.part, arrangement: 'doubleBack', gapMm: p.pair.gapMm, rotationDeg: 0 } }, 0)!;
    return { name: f.name!, profileFamily: p.family, a: f.a, iy: f.iy, iz: f.iz, j: f.j, b: f.b, h: f.h, shape: undefined, tw: undefined, tf: undefined, t: undefined, composition: f.composition };
  }
  const full = profileToSectionFull(p);
  return { name: p.name, profileFamily: p.family, a: full.a, iy: full.iy, iz: full.iz, j: full.j, b: full.b, h: full.h, shape: full.shape, tw: full.tw, tf: full.tf, t: full.t, composition: undefined };
}

const candidates = new Map<string, Section>();

/**
 * A catalogue profile as the model would hold it once written: its fields and its own canonical
 * geometry, which the plastic moduli and the constants are read from. A trial must read this one,
 * never another section's geometry with the profile's numbers on top.
 */
export function candidateSection(p: SteelProfile, rotation = 0): Section {
  const key = `${p.family}|${p.name}|${rotation}|${isPair(p) ? p.pair.gapMm : ''}`;
  let s = candidates.get(key);
  if (!s) {
    s = resolveOnCreate({ id: -1, ...profileFields(p), rotation } as Section);
    if (s.canonical?.kind === 'geometry-backed') candidates.set(key, s);
  }
  return s;
}
