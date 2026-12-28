import type { SolverInput } from '../../../../lib/engine/types';
import type { EditorOptions } from '../../share';
import { FACTORS, STEEL, combinationName, type Section } from '../kit/catalog';
import { profileOf, steelOf } from '../kit/editor.svelte';
import { columnModel } from './solve';
import type { ColumnState } from './state';

/** The column as the editor opens it: its tube and steel, and the dead and live forces in their own cases. */
export function columnForEditor(s: ColumnState, section: Section): { model: SolverInput; options: EditorOptions } {
  const model = columnModel(s, section, []), loads: SolverInput['loads'] = [], cases: number[] = [];
  for (const [p, id] of [[s.dead, 1], [s.live, 2]]) if (p > 0) { loads.push({ type: 'nodal', data: { nodeId: model.nodes.size, fx: 0, fz: -p, my: 0 } }); cases.push(id); }
  return {
    model: { ...model, loads },
    options: {
      sections: new Map([[1, profileOf(section)]]), materials: new Map([[1, steelOf(STEEL[s.code][s.form], section)]]), cases,
      combinations: FACTORS[s.code].map(factors => ({ name: combinationName(factors), factors })), diagram: 'axial',
    },
  };
}
