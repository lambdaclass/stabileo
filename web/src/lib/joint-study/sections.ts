/** A section of the model, or a catalogue profile, as the joint's finite element model takes it. */
import { profileByName, profileToSectionFull, type SteelProfile } from '../data/steel-profiles';
import { FAMILY_CLASSIFICATION } from '../data/section-catalog';
import type { FeSection, FeSectionMake } from '../connection/fe/types';

type SectionLike = { shape?: string; h?: number; b?: number; tf?: number; tw?: number; t?: number };

export function feSectionOf(s: SectionLike | undefined): FeSection | null {
  if (!s?.h || !s.b) return null;
  const tf = s.tf ?? s.t, tw = s.tw ?? s.t;
  switch (s.shape) {
    case 'I': case 'H': return tf && tw ? { shape: 'i', h: s.h, b: s.b, tf, tw } : null;
    case 'U': return tf && tw ? { shape: 'channel', h: s.h, b: s.b, tf, tw } : null;
    case 'T': return tf && tw ? { shape: 'tee', h: s.h, b: s.b, tf, tw } : null;
    case 'L': return tf ? { shape: 'angle', h: s.h, b: s.b, t: tf } : null;
    case 'RHS': return s.t ? { shape: 'box', h: s.h, b: s.b, t: s.t } : null;
    case 'CHS': return s.t ? pipeSection(s.h, s.t) : null;
    default: return null;
  }
}

/** A circular hollow section of outside diameter `d` and wall `t`. */
export const pipeSection = (d: number, t: number): FeSection => ({ shape: 'pipe', d, t, h: d, b: d });

/**
 * How a catalogue profile is made. A rolled one has its root radius as its table gives it, or as
 * DIN 1025-1 and 1026-1 fix it for IPN (r1 = tw) and UPN (r1 = tf); a family whose table gives none
 * has none. A cold-formed tube bends its corners to an inside radius of t (IRAM-IAS U 500-218 fixes
 * the outside one at 2t).
 */
export function makeOf(profile: SteelProfile): FeSectionMake {
  const material = FAMILY_CLASSIFICATION[profile.family]?.material;
  if (material === 'cold-formed-steel') return { make: 'coldFormed', ...(profile.t && profile.family !== 'CHS' ? { bend: profile.t * 1e-3 } : {}) };
  if (material !== 'hot-rolled-steel') return {};
  const r = profile.r ?? (profile.family === 'IPN' ? profile.tw : profile.family === 'UPN' ? profile.tf : undefined);
  return { make: 'rolled', ...(r ? { r: r * 1e-3 } : {}) };
}

const byName = new Map<string, FeSection | null>();

/** The section of a catalogue profile, or null when the catalogue has none of that name or the analysis does not model its shape. */
export function profileSection(name: string): FeSection | null {
  if (!byName.has(name)) {
    const profile = profileByName(name);
    const section = profile ? feSectionOf(profileToSectionFull(profile)) : null;
    byName.set(name, section && profile ? { ...section, ...makeOf(profile) } : section);
  }
  const known = byName.get(name);
  return known ? { ...known } : null;
}

/**
 * A section of the model with how its profile is made, when its name is one of the catalogue's of
 * the same size. What the model says of the section comes first: one declared welded has no root
 * fillets, and one whose numbers are declared (brought from another program) is not looked up.
 */
export function madeSection(section: FeSection | null, name: string | null | undefined, stated: { fabrication?: 'rolled' | 'welded'; declared?: boolean } = {}): FeSection | null {
  if (!section || section.make || !name || stated.declared || stated.fabrication === 'welded') return section;
  const from = profileSection(name);
  const size = (x: FeSection) => (x.shape === 'flat' ? [x.b, x.t] : [x.h, x.b]);
  const same = !!from && from.shape === section.shape && size(from).every((v, k) => Math.abs(v - size(section)[k]!) < 1e-6);
  return from && same ? { ...section, ...(from.make ? { make: from.make } : {}), ...(from.r ? { r: from.r } : {}), ...(from.bend ? { bend: from.bend } : {}) } : section;
}

/** The root radius the joint's model gives a section: a rolled one's, where it fits within its walls. */
export function rootRadiusOf(s: FeSection | null): number {
  if (!s || s.make !== 'rolled' || !(s.r! > 0)) return 0;
  const r = s.r!;
  const fits = s.shape === 'i' ? r < 0.5 * (s.b - s.tw) && s.h - 2 * (s.tf + r) > 0
    : s.shape === 'channel' ? r < s.b - s.tw && s.h - 2 * (s.tf + r) > 0
      : s.shape === 'tee' ? r < 0.5 * (s.b - s.tw) && r < s.h - s.tf
        : s.shape === 'angle' ? r < Math.min(s.h, s.b) - s.t : false;
  return fits ? r : 0;
}

/** A section in a few words, for a member with no catalogue name: its shape and depth by width in millimetres. */
export function sectionLabel(s: FeSection | null): string {
  if (!s) return '—';
  const mm = (v: number) => Math.round(v * 1000);
  if (s.shape === 'pipe') return `Ø${mm(s.d)}×${mm(s.t)}`;
  return s.shape === 'flat' ? `${mm(s.b)}×${mm(s.t)}` : `${s.shape.toUpperCase()} ${mm(s.h)}×${mm(s.b)}`;
}
