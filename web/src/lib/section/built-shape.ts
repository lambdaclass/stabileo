import type { Section } from '../store/model.svelte';
import { computeSectionProperties, generateSectionName, type ShapeType } from '../data/section-shapes';
import { toSectionFields } from './section-choice';

/** A section by what it is, before it has a number in a model. */
export type MemberShape = Omit<Section, 'id'>;

/** A section built from a template of given dimensions, or null when they make none. */
export function builtShape(shapeType: string, params: Readonly<Record<string, number>>, like?: Pick<MemberShape, 'rotation' | 'shearAreas'>): MemberShape | null {
  const type = shapeType as ShapeType, own = { ...params };
  const props = computeSectionProperties(type, own);
  if (!props || !(props.a > 0)) return null;
  const fields = toSectionFields({ kind: 'built', name: generateSectionName(type, own), shapeType, params: own, props, rotationDeg: like?.rotation ?? 0 }, 0);
  return fields ? ({ ...fields, ...(like?.shearAreas ? { shearAreas: like.shearAreas } : {}) } as MemberShape) : null;
}

/** The section at `t` between two of one template, each dimension at t (to `toM`, or exact): null for any other pair. */
export function templateBetween(a: Pick<Section, 'built' | 'rotation' | 'shearAreas'>, b: Pick<Section, 'built'>, t: number, toM = 0): MemberShape | null {
  if (!a.built || !b.built || a.built.shapeType !== b.built.shapeType) return null;
  const to = b.built.params;
  // To twelve figures, so a cut at mid-depth is 450 mm and not 449,999…, and two cuts at one place name one section.
  const params = Object.fromEntries(Object.entries(a.built.params).map(([k, v]) => {
    const w = to[k] ?? v, at = v + (w - v) * t;
    return [k, v === w ? v : Number((toM ? Math.round(at / toM) * toM : at).toPrecision(12))];
  }));
  return builtShape(a.built.shapeType, params, a);
}
