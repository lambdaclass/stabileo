import type { SolverInput } from '../../../../lib/engine/types';
import type { EditorOptions } from '../../share';
import { STEEL, type Section } from '../kit/catalog';
import { profileOf, steelOf } from '../kit/editor.svelte';
import { portalModel } from './solve';
import type { PortalState } from './state';

/** The frame as the editor opens it, with the dead load, the live load and the wind in their own cases. The roof's load is vertical, per metre of member. */
export function portalForEditor(s: PortalState, section: Section): { model: SolverInput; options: EditorOptions } {
  const model = portalModel({ ...s, dead: 0, live: 0, wind: 0 }, section), loads: SolverInput['loads'] = [], cases: number[] = [], vertical: boolean[] = [];
  const add = (load: SolverInput['loads'][number], id: number) => { loads.push(load); cases.push(id); vertical.push(load.type === 'distributed'); };
  for (const [q, id] of [[s.dead, 1], [s.live, 2]]) {
    if (q <= 0) continue;
    for (const e of model.elements.values()) {
      const a = model.nodes.get(e.nodeI)!, b = model.nodes.get(e.nodeJ)!, per = q * (b.x - a.x) / Math.hypot(b.x - a.x, b.z - a.z);
      if (per > 0) add({ type: 'distributed', data: { elementId: e.id, qI: -per, qJ: -per } }, id);
    }
  }
  if (s.wind > 0) add({ type: 'nodal', data: { nodeId: 2, fx: s.wind, fz: 0, my: 0 } }, 3);
  return { model: { ...model, loads }, options: { sections: new Map([[1, profileOf(section)]]), materials: new Map([[1, steelOf(STEEL[s.code].beam, section)]]), cases, vertical } };
}
