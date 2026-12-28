import type { SolverInput } from '../../../../lib/engine/types';
import type { EditorOptions } from '../../share';
import { profileOf, steelOf } from '../kit/editor.svelte';
import { loadingOn, tributary, trussModel, type Assessment, type Loads } from './assess';
import { FACTORS, combinationName } from '../kit/catalog';
import { GROUPS } from './shapes';

/** The truss as the editor opens it: its tubes and steel, and the dead and live loads in their own cases. */
export function trussForEditor(a: Assessment, loads: Loads): { model: SolverInput; options: EditorOptions } {
  const { geometry: g, sizes, steel } = a, loading = loadingOn(g, loads), share = tributary(g, loads.deck);
  const model = trussModel(g, sizes, steel);
  const items: SolverInput['loads'] = [], cases: number[] = [];
  const add = (node: number, down: number, id: number) => { if (down > 0) { items.push({ type: 'nodal', data: { nodeId: node + 1, fx: 0, fz: -down, my: 0 } }); cases.push(id); } };
  g.nodes.forEach((_, k) => { add(k, share[k] * loads.dead, 1); add(k, share[k] * loads.live + (loads.hang > 0 && k === loading.hangAt ? loads.hang : 0), 2); });
  const materials = new Map(GROUPS.map((group, k) => [k + 1, steelOf(steel, sizes[group])]));
  return {
    model: {
      ...model, loads: items,
      materials: new Map(GROUPS.map((_, k) => [k + 1, { id: k + 1, e: steel.e, nu: 0.3 }])),
      elements: new Map([...model.elements].map(([id, e]) => [id, { ...e, materialId: e.sectionId }])),
    },
    options: { sections: new Map(GROUPS.map((group, k) => [k + 1, profileOf(sizes[group])])), materials, cases, combinations: FACTORS[a.code].map(factors => ({ name: combinationName(factors), factors })), selfWeight: true, diagram: 'axial' },
  };
}
