import { describe, expect, it } from 'vitest';
import { carriesRoof, TRUSS_KINDS } from '../../engine/generators/truss-topology';
import { modelStore, uiStore } from '../../store';
import { parseShed, topologyOf } from '../capabilities/parametric';
import { placeGenerated } from '../generated-place';
import { shedGeometry, type ShedLoadModel } from '../shed/geometry';
import { windLoads } from '../shed/wind';

const LONG = 15, SPAN = 16;
const push = { nameKey: '', windward: () => 1, leeward: () => 0, side: () => 0, roof: () => 0 };
const lift = { ...push, windward: () => 0, roof: () => -1 };

describe('a wind of 1 kN/m² on a shed adds up to the wall and the roof it pushes', () => {
  it.each(TRUSS_KINDS.flatMap((kind) => [false, true].flatMap((monopitch) => ['solid', 'lattice'].flatMap((columns) => [1, 2].map((spans) => ({ kind, monopitch, columns, spans }))))))('$kind, one slope: $monopitch, $columns columns, $spans span(s)', ({ kind, monopitch, columns, spans }) => {
    uiStore.analysisMode = 'pro';
    modelStore.clear();
    const { spec } = parseShed({ span_m: SPAN, bay_m: 5, frames: 4, clear_height_m: 6, spans, truss: { kind, monopitch, rise_m: 1.6 }, columns: { kind: columns }, interpretation: 'x' });
    placeGenerated(spec, '2026-12-25T00:00:00Z');
    const members = topologyOf(spec).members;
    const roles = new Map([...modelStore.elements.keys()].sort((a, b) => a - b).map((id, k) => [id, carriesRoof(members[k]) ? 'purlin' : members[k]?.role ?? 'bracing']));
    const model = { nodes: modelStore.nodes, elements: modelStore.elements, sections: modelStore.sections, materials: modelStore.materials } as unknown as ShedLoadModel;
    const g = shedGeometry(model, (id) => roles.get(id), 6), roofAt = (x: number) => Math.max(...[...modelStore.nodes.values()].filter((n) => Math.abs(n.x - x) < 1e-6).map((n) => n.z ?? 0));
    const STEP = monopitch && kind !== 'pratt' ? 1.6 : 0;
    const total = (c: ReturnType<typeof windLoads>, along: 'x' | 'z') => c.nodal.reduce((s, n) => s + (along === 'x' ? n.fx : n.fz), 0) + c.distributed.reduce((s, d) => {
      const e = model.elements.get(d.elementId)!, a = model.nodes.get(e.nodeI)!, b = model.nodes.get(e.nodeJ)!;
      const length = (d.b ?? Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0))) - (d.a ?? 0);
      return s + (along === 'x' ? ((d.qX ?? 0) + (d.qXJ ?? d.qX ?? 0)) / 2 : (d.q + (d.qJ ?? d.q)) / 2) * length;
    }, 0);
    expect(total(windLoads(model, g, push, {}, 'x', 1), 'x')).toBeCloseTo(LONG * roofAt(0), 6);
    expect(total(windLoads(model, g, push, {}, 'x', -1), 'x')).toBeCloseTo(-LONG * (roofAt(SPAN * spans) + (spans - 1) * STEP), 6);
    expect(total(windLoads(model, g, lift, {}, 'x', 1), 'z')).toBeCloseTo(LONG * SPAN * spans, 6);
  });
});
