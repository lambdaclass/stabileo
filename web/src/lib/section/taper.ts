import type { Section } from '../store/model.svelte';
import { FAMILY_CLASSIFICATION } from '../data/section-catalog';
import { familyToShape, profileNamed } from '../data/steel-profiles';
import { builtShape, templateBetween, type MemberShape } from './built-shape';
import { variableCutSection } from './variable';

/** A section stated somewhere along a line of members: `at` runs from 0 at its start to 1 at its end. */
export interface TaperStation { at: number; section: MemberShape }

const tenth = (mm: number) => Math.round(mm * 10) / 1e4;

/** The template of a rolled profile's own plates, m: a welded I for an I or an H, a channel, a tube; null for the rest. */
export function platesOf(profileName: string): { shapeType: string; params: Record<string, number> } | null {
  const p = profileNamed(profileName.trim().toUpperCase()), series = p && FAMILY_CLASSIFICATION[p.family]?.series;
  if (!p) return null;
  const h = tenth(p.h), b = tenth(p.b);
  if ((series === 'i-beam' || series === 'channel') && p.tw && p.tf) return { shapeType: series === 'i-beam' ? 'I-custom' : 'U-custom', params: { h, b, tw: tenth(p.tw), tf: tenth(p.tf) } };
  if (series !== 'hollow' || !p.t) return null;
  return familyToShape(p.family) === 'CHS' ? { shapeType: 'hollow-circular', params: { d: h, t: tenth(p.t) } } : { shapeType: 'hollow-rect', params: { b, h, t: tenth(p.t) } };
}

/** The template a section can vary as: its own, or that of a single rolled profile's plates. */
export function asTemplate(s: MemberShape): { shapeType: string; params: Record<string, number> } | null {
  if (s.built) return { shapeType: s.built.shapeType, params: { ...s.built.params } };
  if (s.drawn || s.declared || s.composite || (s.composition && s.composition.arrangement !== 'single')) return null;
  return platesOf(s.composition?.profileName ?? s.name);
}

/** A section as its template, which is itself when it has one; null for one that has none. */
export function templated(s: MemberShape): MemberShape | null {
  const t = asTemplate(s);
  return s.built ? s : t && builtShape(t.shapeType, t.params, s);
}

/** Two sections as the two ends of one that varies: of one template each, or two drawings of the same parts. */
export function varyingPair(a: MemberShape, b: MemberShape): [MemberShape, MemberShape] | null {
  if ((a.rotation ?? 0) !== (b.rotation ?? 0)) return null;
  if (a.drawn && b.drawn) return variableCutSection({ ...a, id: 1 } as Section, { ...b, id: 2 } as Section, 0.5) ? [a, b] : null;
  const p = templated(a), q = templated(b);
  return p && q && p.built!.shapeType === q.built!.shapeType ? [p, q] : null;
}

/** The section between two that vary into each other (`varyingPair`), at `t` from the first; its dimensions to the figure given, exact when none. */
export function sectionBetween(a: MemberShape, b: MemberShape, t: number, toM = 0): MemberShape | null {
  if (t <= 1e-9) return a;
  if (t >= 1 - 1e-9) return b;
  if (!a.built || !b.built) return variableCutSection({ ...a, id: 1 } as Section, { ...b, id: 2 } as Section, t);
  return templateBetween(a, b, t, toM);
}

/** The section at `at` along the stations, which run from 0 to 1 in order. */
export function sectionAlong(stations: readonly TaperStation[], at: number, toM = 0): MemberShape | null {
  const k = Math.min(stations.length - 2, Math.max(0, stations.findIndex((s, i) => i > 0 && at <= s.at + 1e-9) - 1));
  const a = stations[k]!, b = stations[k + 1]!;
  return sectionBetween(a.section, b.section, (at - a.at) / (b.at - a.at), toM);
}
