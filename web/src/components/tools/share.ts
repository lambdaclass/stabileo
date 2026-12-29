import { deflateSync } from 'fflate';
import type { SolverInput } from '../../lib/engine/types';
import metadata from 'virtual:result-change-metadata?tools';

const next = (ids: Iterable<number>) => Math.max(0, ...ids) + 1;

/** What the editor should know besides the solver's input: real profiles and steel, and which load is which. */
export type EditorOptions = {
  massPerLength?: number;
  /** By section id: the catalogue name and the dimensions, m. */
  sections?: ReadonlyMap<number, { name: string; shape: 'I' | 'CHS' | 'RHS' | 'rect'; h: number; b: number; t?: number; tw?: number; tf?: number; iy: number; j?: number }>;
  /** By material id; `rho` in kN/m³. */
  materials?: ReadonlyMap<number, { name: string; rho: number; fy?: number; fu?: number }>;
  /** Load case of each load of the model, in order: 1 dead, 2 live, 3 wind. */
  cases?: readonly number[];
  /** Which loads of the model, in order, act along the vertical and not across their member. */
  vertical?: readonly boolean[];
  /** Factors on the dead and the live case. */
  combinations?: readonly { name: string; factors: readonly [number, number] }[];
  selfWeight?: boolean;
  diagram?: 'moment' | 'axial' | 'deformed';
};

export function editorUrl(model: SolverInput, name: string, options: EditorOptions = {}) {
  const { massPerLength, sections, materials, cases, vertical, combinations, selfWeight = false, diagram = 'moment' } = options;
  const compact = {
    m: '2d', dp: 'xy', nm: name, lx: 'zUpStrongAxis', sv: 6,
    n: [...model.nodes.values()].map(n => [n.id, n.x, n.z]),
    mt: [...model.materials.values()].map(m => {
      const known = materials?.get(m.id);
      const row = [m.id, known?.name ?? 'E', m.e, m.nu, known?.rho ?? (massPerLength ? massPerLength / model.sections.values().next().value!.a * 9.81 / 1000 : 0)];
      return known?.fy === undefined ? row : [...row, known.fy, ...(known.fu === undefined ? [] : [{ fu: known.fu }])];
    }),
    sc: [...model.sections.values()].map(s => {
      const known = sections?.get(s.id);
      return known ? [s.id, known.name, s.a, s.iz, { s: known.shape, h: known.h, b: known.b, t: known.t, w: known.tw, f: known.tf, iy: known.iy, j: known.j }] : [s.id, 'I', s.a, s.iz];
    }),
    e: [...model.elements.values()].map(e => {
      const row = [e.id, e.type === 'truss' ? 1 : 0, e.nodeI, e.nodeJ, e.materialId, e.sectionId];
      if (e.type === 'truss' || (!e.hingeStart && !e.hingeEnd)) return row;
      return [...row, { ...(e.hingeStart ? { ri: { mz: true } } : {}), ...(e.hingeEnd ? { rj: { mz: true } } : {}) }];
    }),
    s: [...model.supports.values()].map(s => [s.id, s.nodeId, s.type]),
    l: model.loads.map((l, i) => ({ ...l, data: { ...l.data, id: i + 1, caseId: cases?.[i] ?? 1, ...(vertical?.[i] ? { isGlobal: true } : {}) } })),
    co: combinations?.map(({ name, factors }, i) => ({ id: i + 1, name, factors: factors.flatMap((factor, k) => (factor ? [{ caseId: k + 1, factor }] : [])) })),
    ni: [next(model.nodes.keys()), 2, 2, next(model.elements.keys()), next(model.supports.keys()), model.loads.length + 1],
    _: { autoSolve: true, diagramType: diagram, includeSelfWeight: selfWeight },
    sw: { resultsVersion: metadata.currentResultsVersion, resultsSchemaVersion: 1, analyses: [] },
  };
  const bytes = deflateSync(new TextEncoder().encode(JSON.stringify(compact)));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const query = typeof location !== 'undefined' && new URLSearchParams(location.search).get('e2e') === '1' ? '?e2e=1' : '';
  return `/app/basic${query}#data=2.${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}
