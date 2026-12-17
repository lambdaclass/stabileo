/**
 * The sections a steel or composite column or beam is drawn with: a catalogue profile as a model
 * section (the one already there when the model has it), and the six composite columns CYPECAD
 * offers, as one section in the concrete's units.
 *
 * A composite section's stiffness is the concrete's plus the steel's taken n = Es/Ec times, the
 * profile centred; its design is not carried yet, and its `composite` record says what it is made
 * of so a later check, or a drawing, can read it.
 */
import { modelStore } from '../../store/model.svelte';
import { profileByName, profileToSectionFull, type SteelProfile } from '../../data/steel-profiles';

export const COMPOSITE_KINDS = ['encasedRect', 'encasedCircle', 'filledRect', 'filledSquare', 'filledCircle', 'filledBox'] as const;
export type CompositeKind = (typeof COMPOSITE_KINDS)[number];
/** Whether the composite is a concrete outline drawn around a profile, or a tube the concrete fills. */
export const encased = (k: CompositeKind) => k === 'encasedRect' || k === 'encasedCircle';
/** The profile families a composite takes: an I or H inside concrete, or the tube it fills. */
/** The catalogue series a steel column and a steel beam are picked from. */
export const COLUMN_PROFILE_FAMILIES: readonly string[] = ['HEB', 'HEA', 'HEM', 'IPB', 'IPBL', 'IPBV', 'IPE', 'IPN', 'W', 'HP', 'UPN', 'RHS', 'SHS', 'CHS'];
export const BEAM_PROFILE_FAMILIES: readonly string[] = ['IPE', 'IPN', 'HEA', 'HEB', 'IPBL', 'IPB', 'W', 'UPN', 'C', 'RHS'];

export const COMPOSITE_FAMILIES: Record<CompositeKind, readonly string[]> = {
  encasedRect: ['HEB', 'HEA', 'HEM', 'IPB', 'IPBL', 'IPBV', 'IPE', 'IPN', 'W', 'HP'],
  encasedCircle: ['HEB', 'HEA', 'HEM', 'IPB', 'IPBL', 'IPBV', 'IPE', 'W', 'HP'],
  filledRect: ['RHS'], filledSquare: ['SHS'], filledCircle: ['CHS'], filledBox: ['RHS', 'SHS'],
};

const ES = 200000;

/** The model section of a catalogue profile: the one already there by that name, or a new one. */
export function sectionForProfile(name: string): number | null {
  const p = profileByName(name);
  if (!p) return null;
  for (const s of modelStore.sections.values()) if (s.name === p.name && s.profileFamily === p.family) return s.id;
  const f = profileToSectionFull(p);
  return modelStore.addSection({ name: p.name, profileFamily: p.family, a: f.a, iz: f.iz, iy: f.iy, j: f.j, b: f.b, h: f.h, shape: f.shape, tw: f.tw, tf: f.tf, t: f.t });
}

export interface CompositeSpec {
  kind: CompositeKind;
  profile: string;
  /** The concrete's outline, m: b × h, or the diameter in `b` for a circle. Ignored for a filled tube. */
  b?: number;
  h?: number;
  concreteId: number;
}

/** The properties of a composite section, in the concrete's units; null when its profile is not in the catalogue or does not fit. */
export function compositeProperties(c: CompositeSpec, p: SteelProfile | null = profileByName(c.profile)) {
  if (!p) return null;
  const s = profileToSectionFull(p);
  const ec = modelStore.materials.get(c.concreteId)?.e ?? 30000;
  const n = ES / ec;
  let ac: number, izc: number, iyc: number, b: number, h: number;
  if (encased(c.kind)) {
    if (c.kind === 'encasedCircle') {
      const d = c.b ?? 0;
      b = h = d;
      ac = Math.PI * d * d / 4 - s.a;
      izc = iyc = Math.PI * d ** 4 / 64 - s.iz;
    } else {
      b = c.b ?? 0; h = c.h ?? 0;
      ac = b * h - s.a;
      izc = b * h ** 3 / 12 - s.iz;
      iyc = h * b ** 3 / 12 - s.iy;
    }
    if (b < s.b + 0.04 || h < s.h + 0.04) return null;
  } else {
    b = s.b; h = s.h;
    const t = s.t ?? 0.005;
    if (c.kind === 'filledCircle') {
      const d = b - 2 * t;
      ac = Math.PI * d * d / 4;
      izc = iyc = Math.PI * d ** 4 / 64;
    } else {
      const bi = b - 2 * t, hi = h - 2 * t;
      ac = bi * hi; izc = bi * hi ** 3 / 12; iyc = hi * bi ** 3 / 12;
    }
  }
  return { a: ac + n * s.a, iz: izc + n * s.iz, iy: iyc + n * s.iy, b, h, n, steel: s };
}

/** The model section of a composite column, made once per kind, outline and profile. */
export function compositeSection(c: CompositeSpec): number | null {
  const p = profileByName(c.profile);
  const k = compositeProperties(c, p);
  if (!p || !k) return null;
  const cm = (m: number) => Math.round(m * 100);
  const name = encased(c.kind) ? `${c.kind === 'encasedCircle' ? `Ø${cm(k.b)}` : `${cm(k.b)}×${cm(k.h)}`} + ${p.name}` : `${p.name} + H°`;
  for (const s of modelStore.sections.values()) if (s.name === name && s.composite?.kind === c.kind && s.composite.concreteId === c.concreteId) return s.id;
  const j = encased(c.kind) ? Math.min(k.b, k.h) ** 3 * Math.max(k.b, k.h) / 3 * 0.3 : k.steel.j ?? undefined;
  return modelStore.addSection({
    name, a: k.a, iz: k.iz, iy: k.iy, ...(j ? { j } : {}), b: k.b, h: k.h,
    shape: c.kind === 'filledCircle' ? 'CHS' : 'rect', ...(c.kind === 'filledCircle' && k.steel.t ? { t: k.steel.t } : {}),
    composite: { kind: c.kind, profile: p.name, concreteId: c.concreteId },
  });
}

/**
 * A profile's outline in plan, around its centre: an I or H as its twelve corners (flanges `b`
 * wide along the first side, `h` apart along the second), anything else as its bounding
 * rectangle. Metres; null when the profile is not in the catalogue.
 */
export function profileOutline(name: string): Array<[number, number]> | null {
  const p = profileByName(name);
  if (!p) return null;
  const b = p.b / 1000, h = p.h / 1000;
  const shape = profileToSectionFull(p).shape;
  if ((shape === 'I' || shape === 'H') && p.tw && p.tf) {
    const tw = p.tw / 1000, tf = p.tf / 1000;
    return [[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, -h / 2 + tf], [tw / 2, -h / 2 + tf], [tw / 2, h / 2 - tf], [b / 2, h / 2 - tf],
      [b / 2, h / 2], [-b / 2, h / 2], [-b / 2, h / 2 - tf], [-tw / 2, h / 2 - tf], [-tw / 2, -h / 2 + tf], [-b / 2, -h / 2 + tf]];
  }
  return [[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, h / 2], [-b / 2, h / 2]];
}
