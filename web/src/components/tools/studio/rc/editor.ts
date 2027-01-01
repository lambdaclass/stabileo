import type { SolverInput } from '../../../../lib/engine/types';
import { concreteClassOf, concreteModulus } from '../../../../lib/rc-sheets/concrete-classes';
import type { EditorOptions } from '../../share';
import type { Materials } from './beam-design';
import { RC } from './codes';
import { UNIT_WEIGHT } from './forces';
import type { RcBeamState, RcColumnState } from './state';

type Opened = { model: SolverInput; options: EditorOptions };

type Bars = Pick<SolverInput, 'nodes' | 'materials' | 'sections' | 'elements'>;

function member(s: RcBeamState | RcColumnState, m: Materials, nodes: [number, number][]): { bars: Bars; own: Pick<EditorOptions, 'sections' | 'materials'> } {
  const cm = (v: number) => Math.round(v * 100);
  return {
    bars: {
      nodes: new Map(nodes.map(([x, z], k) => [k + 1, { id: k + 1, x, z }])),
      materials: new Map([[1, { id: 1, e: concreteModulus(s.code, m.fc), nu: 0.2 }]]),
      sections: new Map([[1, { id: 1, a: s.b * s.h, iz: (s.b * s.h ** 3) / 12 }]]),
      elements: new Map(nodes.slice(1).map((_, k) => [k + 1, { id: k + 1, type: 'frame' as const, nodeI: k + 1, nodeJ: k + 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }])),
    },
    own: {
      sections: new Map([[1, { name: `${cm(s.b)}×${cm(s.h)}`, shape: 'rect' as const, h: s.h, b: s.b, iy: (s.h * s.b ** 3) / 12 }]]),
      materials: new Map([[1, { name: concreteClassOf(s.code, m.fc).name, rho: UNIT_WEIGHT }]]),
    },
  };
}

/** The beam as the editor opens it: one bar, or two around a point load, with its loads unfactored and the code's combinations. */
export function beamForEditor(s: RcBeamState, m: Materials): Opened {
  const inner = s.point > 0 && s.at > 0 && s.at < 1, x = inner ? [0, s.at * s.span, s.span] : [0, s.span];
  const { bars, own } = member(s, m, x.map((v) => [v, 0]));
  const loads: SolverInput['loads'] = [], cases: number[] = [];
  for (const [q, id] of [[s.dead, 1], [s.live, 2]] as const) if (q > 0) for (const k of bars.elements.keys()) { loads.push({ type: 'distributed', data: { elementId: k, qI: -q, qJ: -q } }); cases.push(id); }
  if (s.point > 0) { loads.push({ type: 'nodal', data: { nodeId: inner ? 2 : s.at > 0 ? x.length : 1, fx: 0, fz: -s.point, my: 0 } }); cases.push(2); }
  const ends: [number, 'fixed' | 'pinned' | 'rollerX'][] = s.ends === 'cantilever' ? [[1, 'fixed']] : [[1, s.ends === 'simple' ? 'pinned' : 'fixed'], [x.length, s.ends === 'both' ? 'fixed' : 'rollerX']];
  return {
    model: { ...bars, supports: new Map(ends.map(([nodeId, type], k) => [k + 1, { id: k + 1, nodeId, type }])), loads },
    options: { ...own, cases, combinations: RC[s.code].factors.map((factors) => ({ name: factors.flatMap((f, k) => (f ? [`${f} ${'DL'[k]}`] : [])).join(' + '), factors })), selfWeight: true },
  };
}

/** The column with its design forces: held sideways at both ends, and the same moment at each. */
export function columnForEditor(s: RcColumnState, m: Materials): Opened {
  const { bars, own } = member(s, m, [[0, 0], [0, s.height]]);
  const loads: SolverInput['loads'] = [{ type: 'nodal', data: { nodeId: 2, fx: 0, fz: -s.n, my: s.m } }];
  if (s.m > 0) loads.push({ type: 'nodal', data: { nodeId: 1, fx: 0, fz: 0, my: -s.m } });
  return {
    model: { ...bars, supports: new Map([[1, { id: 1, nodeId: 1, type: 'pinned' as const }], [2, { id: 2, nodeId: 2, type: 'rollerZ' as const }]]), loads },
    options: own,
  };
}
