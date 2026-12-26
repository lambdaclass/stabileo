import { beforeAll, describe, expect, it } from 'vitest';
import { initSolver } from '../../../../engine/wasm-solver';
import { DEFAULT_SHED_PARAMS, generateShed, type ShedParams } from '../../../../engine/generators/shed';
import { DEFAULT_TRUSS_PARAMS, generateTruss, TRUSS_KINDS, WEB_PATTERNS, type TrussParams } from '../../../../engine/generators/truss-topology';
import { defaultProfileSpec, emitModel, requiredRoles } from '../../../../engine/generators/emit';
import type { Topology } from '../../../../engine/generators/truss-topology';
import { columnParts } from '../columns';
import { roofParts } from '../roofs';

beforeAll(async () => { await initSolver(); });

const SECTION: Record<string, string> = { chord: 'IPE 140', post: 'L 50x50x5', diagonal: 'L 60x60x6', rafter: 'IPE 450', column: 'HEB 300', beam: 'IPE 200', purlin: 'UPN 120', bracing: 'L 40x40x4' };
/** The snapshot of a generated topology, and the role of each of its members. */
const model = (t: Topology) => {
  const g = emitModel(t, { name: 'x', profiles: Object.fromEntries(requiredRoles(t).map((r) => [r, defaultProfileSpec(SECTION[r] ?? 'IPE 200')])) });
  const pairs = (rows: Array<{ id: number }>) => rows.map((r) => [r.id, r]);
  const snap = { analysisMode: 'pro', nodes: pairs(g.json.nodes as never), elements: pairs(g.json.elements as never), sections: pairs(g.json.sections as never), supports: pairs(g.json.supports as never), materials: [], loads: [] };
  return { snap: snap as never, roles: new Map(g.json.elements.map((e, k) => [e.id, t.members[k]!.role])) };
};
const shed = (truss: Partial<TrussParams>, over: Partial<ShedParams> = {}) =>
  generateShed({ ...DEFAULT_SHED_PARAMS, spanM: 24, bayM: 6, frames: 5, clearHeightM: 7, columnKind: 'solid', ...over, truss: { ...DEFAULT_TRUSS_PARAMS, riseM: 2.4, endDepthM: 1.2, depthM: 1.6, panelsPerHalf: 6, ...truss } });
const IN_TRUSS = new Set(['chord', 'post', 'diagonal']);

const lattices = TRUSS_KINDS.filter((k) => k !== 'rolledPortal');
describe('the trusses of a shed, told from everything else by their shape', () => {
  it.each(lattices.flatMap((kind) => WEB_PATTERNS.map((webPattern) => [kind, webPattern] as const)))('%s, %s web', (kind, webPattern) => {
    for (const over of [{}, { columnKind: 'lattice' as const }, { bracingBays: 'all' as const }, { spans: 2 }] as Array<Partial<ShedParams>>) {
      const { snap, roles } = model(shed({ kind, webPattern }, over)), { all: columns, latticed } = columnParts(snap, true);
      expect(latticed, JSON.stringify(over)).toBe(over.columnKind ? 10 : 0);
      expect([...columns].filter((id) => !(over.columnKind ? IN_TRUSS : new Set(['column'])).has(roles.get(id)!)).map((id) => roles.get(id))).toEqual([]);
      const found = new Set(roofParts(snap, true).trusses.flat()), wanted = [...roles].filter(([id, r]) => IN_TRUSS.has(r) && !columns.has(id)).map(([id]) => id);
      const label = JSON.stringify(over);
      expect([...found].filter((id) => !IN_TRUSS.has(roles.get(id)!)).map((id) => roles.get(id)), `${label}: others taken for a truss`).toEqual([]);
      expect(wanted.filter((id) => !found.has(id)).map((id) => roles.get(id)), `${label}: missed`).toEqual([]);
    }
  });

  it.each(lattices.flatMap((kind) => WEB_PATTERNS.map((webPattern) => [kind, webPattern] as const)))('%s, %s web, alone on its supports, pinned or rigid', (kind, webPattern) => {
    for (const rigid of [false, true]) {
      const { snap, roles } = model(generateTruss({ ...DEFAULT_TRUSS_PARAMS, spanM: 24, riseM: 2.4, depthM: 1.6, endDepthM: 1.2, kind, webPattern }));
      if (rigid) for (const [, e] of (snap as unknown as { elements: Array<[number, { type: string }]> }).elements) e.type = 'frame';
      expect([...columnParts(snap, true).all]).toEqual([]);
      expect(roofParts(snap, true).trusses, `${rigid}`).toEqual([[...roles.keys()]]);
    }
  });

  it('a shed of solid-web rafters has no truss, and its rafters are the sloped beams', () => {
    for (const over of [{}, { columnKind: 'lattice' as const }, { bracingBays: 'all' as const }]) {
      const { snap, roles } = model(shed({ kind: 'rolledPortal', rafterPanels: 6 }, over)), parts = roofParts(snap, true);
      expect(parts.trusses).toEqual([]);
      expect([...parts.rafters]).toEqual([...roles].filter(([, r]) => r === 'rafter').map(([id]) => id));
    }
  });
});
