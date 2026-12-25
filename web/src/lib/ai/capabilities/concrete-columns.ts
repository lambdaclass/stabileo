import type { GeneratedModel } from '../../engine/generators/emit';
import type { Topology } from '../../engine/generators/truss-topology';
import { tp } from '../../i18n';
import { type GradePreference, materialFields } from './changes/define-material';
import { sectionFields } from './changes/define-section';
import { AiActionError } from './limits';

/** A steel shed's columns in reinforced concrete: their sides, m, the depth in the frame's plane, and the grade by its catalogue id. */
export interface ConcreteColumns { b: number; h: number; grade: string; region?: string }

/** C30 names a timber too: here it can only be the concrete. */
const concreteOf = (grade: string, prefer: GradePreference) => materialFields({ grade, family: 'concrete' }, prefer);

const MIN_SIDE = 0.2, MAX_SIDE = 2;
const upTo5cm = (v: number) => Math.ceil(v * 20 - 1e-9) / 20;

/** Sides nobody gave: a depth about a twelfth of the height, for a column fixed at its base with the roof resting on it. */
export function concreteColumns(raw: Readonly<Record<string, unknown>>, heightM: number, grade: string, region?: string): ConcreteColumns {
  const side = (key: 'b' | 'h', usual: number) => {
    const v = raw[key] ?? usual;
    if (typeof v !== 'number' || !(v >= MIN_SIDE && v <= MAX_SIDE)) throw new AiActionError(tp('ai.bld.bad', { detail: `columns.${key} must be from ${MIN_SIDE} to ${MAX_SIDE} m` }));
    return v;
  };
  const asked = typeof raw.concrete === 'string' && raw.concrete.trim() ? raw.concrete.trim() : grade;
  concreteOf(asked, { region });
  return { b: side('b', Math.max(0.3, upTo5cm(heightM / 20))), h: side('h', Math.max(0.3, upTo5cm(heightM / 12))), grade: asked, ...(region ? { region } : {}) };
}

const cm = (m: number) => +(m * 100).toFixed(1);
export const concreteColumnsSaid = (c: ConcreteColumns): string => tp('ai.gen.columnConcrete', { b: cm(c.b), h: cm(c.h), grade: concreteOf(c.grade, c).name });

/** The generated model with its columns of concrete, the profile they were emitted with taken out where nothing else has it. */
export function withConcreteColumns(json: GeneratedModel['json'], topology: Topology, c: ConcreteColumns): GeneratedModel['json'] {
  const material = { id: Math.max(...json.materials.map((m) => m.id)) + 1, ...concreteOf(c.grade, c) };
  const section = { id: Math.max(...json.sections.map((s) => s.id)) + 1, ...sectionFields({ shape: 'concrete-rect', b: c.b, h: c.h }, () => { throw new Error('a rectangle has one material'); }) };
  const elements = json.elements.map((e, k) => (topology.members[k]?.role === 'column' ? { ...e, sectionId: section.id, materialId: material.id } : e));
  const used = new Set(elements.map((e) => e.sectionId));
  return { ...json, elements, materials: [...json.materials, material], sections: [...json.sections.filter((s) => used.has(s.id)), section] };
}
