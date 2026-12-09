/** A section of the model, or a catalogue profile, as the joint's finite element model takes it. */
import { profileByName, profileToSectionFull } from '../data/steel-profiles';
import type { FeSection } from '../connection/fe/types';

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

/** The section of a catalogue profile, or null when the catalogue has none of that name or the analysis does not model its shape. */
export function profileSection(name: string): FeSection | null {
  const profile = profileByName(name);
  return profile ? feSectionOf(profileToSectionFull(profile)) : null;
}

/** A section in a few words, for a member with no catalogue name: its shape and depth by width in millimetres. */
export function sectionLabel(s: FeSection | null): string {
  if (!s) return '—';
  const mm = (v: number) => Math.round(v * 1000);
  if (s.shape === 'pipe') return `Ø${mm(s.d)}×${mm(s.t)}`;
  return s.shape === 'flat' ? `${mm(s.b)}×${mm(s.t)}` : `${s.shape.toUpperCase()} ${mm(s.h)}×${mm(s.b)}`;
}
