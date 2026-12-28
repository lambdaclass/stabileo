import type { SolverInput } from '../../../../lib/engine/types';
import { checkAxial } from '../kit/axial-check';
import { STEEL, type Section } from '../kit/catalog';
import type { Engine } from '../kit/engine.svelte';
import { LIMITS, designForce, type ColumnState, type Ends } from './state';

/** `length` is the height of the hinged column that buckles under the same force, as a share of the column's; `shape` goes from the base up, the largest 1. */
export type Buckled = { length: number; shape: [height: number, side: number][] };

const PARTS = 12;
/** The slenderness codes advise not to pass in compression. */
export const SLENDER = 200;

export function columnModel(s: Pick<ColumnState, 'height' | 'ends' | 'brace' | 'code' | 'form'>, section: Pick<Section, 'a' | 'i'>, loads: SolverInput['loads'], parts = 1): SolverInput {
  const held = s.brace > 0, marks = held && s.brace < 1 ? [0, s.brace, 1] : [0, 1];
  const each = Math.ceil(parts / (marks.length - 1));
  const heights = [0, ...marks.slice(1).flatMap((to, k) => Array.from({ length: each }, (_, j) => marks[k] + (to - marks[k]) * (j + 1) / each))].map(t => t * s.height);
  const top = heights.length, supports: SolverInput['supports'] = new Map([[1, { id: 1, nodeId: 1, type: s.ends === 'pinned' ? 'pinned' as const : 'fixed' as const }]]);
  if (s.ends !== 'flagpole') supports.set(2, { id: 2, nodeId: top, type: s.ends === 'fixed' ? 'guidedZ' : 'rollerZ' });
  if (held) supports.set(3, { id: 3, nodeId: s.brace < 1 ? each + 1 : top, type: 'rollerZ' });
  return {
    nodes: new Map(heights.map((z, k) => [k + 1, { id: k + 1, x: 0, z }])),
    materials: new Map([[1, { id: 1, e: STEEL[s.code][s.form].e, nu: 0.3 }]]),
    sections: new Map([[1, { id: 1, a: section.a, iz: section.i }]]),
    elements: new Map(heights.slice(1).map((_, k) => [k + 1, { id: k + 1, type: 'frame' as const, nodeI: k + 1, nodeJ: k + 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }])),
    supports, loads,
  };
}

const known = new Map<string, Buckled>();

/** How the column bends when it buckles. It depends on its ends and its brace alone, not on its height or its tube. */
export function buckled(engine: Engine, ends: Ends, brace: number): Buckled {
  const key = `${ends} ${brace}`, before = known.get(key);
  if (before) return before;
  const height = 5, i = 1e-5, code = 'ec3', form = 'square', ei = STEEL[code][form].e * 1000 * i;
  const model = columnModel({ height, ends, brace, code, form }, { a: 0.01, i }, [], PARTS), top = model.nodes.size;
  const { modes } = engine.solveBuckling({ ...model, loads: [{ type: 'nodal', data: { nodeId: top, fx: 0, fz: -1, my: 0 } }] }, 1) as { modes: { loadFactor: number; displacements: { nodeId: number; ux: number }[] }[] };
  const side = new Map(modes[0].displacements.map(d => [d.nodeId, d.ux])), most = [...side.values()].reduce((a, b) => (Math.abs(b) > Math.abs(a) * (1 + 1e-6) ? b : a), 0);
  const answer: Buckled = { length: Math.PI * Math.sqrt(ei / modes[0].loadFactor) / height, shape: [...model.nodes.values()].map(n => [n.z / height, (side.get(n.id) ?? 0) / most]) };
  if (known.size > 400) known.clear();
  known.set(key, answer);
  return answer;
}

/** What the code lets each tube carry in compression, kN, at an effective length in m. */
export function strengths(engine: Pick<Engine, 'checkSteelMembers' | 'checkEc3Members'>, s: Pick<ColumnState, 'code' | 'form'>, members: readonly { section: Section; length: number }[]): number[] {
  const steel = STEEL[s.code][s.form];
  return checkAxial(engine, s.code, members.map(m => ({ ...m, steel, n: -1 }))).map(r => 1 / r.ratio);
}

/** The force at which an ideal column would buckle, kN. */
export const euler = (s: Pick<ColumnState, 'code' | 'form'>, section: Pick<Section, 'i'>, length: number) => Math.PI ** 2 * STEEL[s.code][s.form].e * 1000 * section.i / length ** 2;

/** The lightest tube that carries the column's force and is not too slender. */
export function pickColumn(engine: Engine, s: ColumnState, sections: readonly Section[], held = buckled(engine, s.ends, s.brace)): Section | null {
  const length = held.length * s.height, { n } = designForce(s), stiff = sections.filter(c => length / c.r <= SLENDER);
  const strong = strengths(engine, s, stiff.map(section => ({ section, length })));
  return stiff.find((_, k) => strong[k] >= n) ?? null;
}

export type StrengthCurve = { code: [height: number, force: number][]; ideal: [height: number, force: number][] };

/** The strength of one tube at every height, by the code and of the ideal column. */
export function strengthCurve(engine: Engine, s: Pick<ColumnState, 'code' | 'form'>, section: Section, share: number, samples = 44): StrengthCurve {
  const [from, to] = LIMITS.height, heights = Array.from({ length: samples + 1 }, (_, k) => from + (to - from) * k / samples);
  const code = strengths(engine, s, heights.map(h => ({ section, length: share * h })));
  return { code: heights.map((h, k) => [h, code[k]]), ideal: heights.map(h => [h, euler(s, section, share * h)]) };
}
