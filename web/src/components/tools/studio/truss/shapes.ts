import { generateTruss, type Topology } from '../../../../lib/engine/generators/truss-topology';

export const SHAPES = ['pratt', 'howe', 'warren', 'gable', 'fink', 'bowstring', 'cantilever'] as const;
export type ShapeId = typeof SHAPES[number];

export type Group = 'top' | 'bottom' | 'web';
export const GROUPS: readonly Group[] = ['top', 'bottom', 'web'];

export type Chord = 'top' | 'bottom';
export type TrussNode = { x: number; z: number; chord: Chord };
export type TrussBar = { a: number; b: number; group: Group };
export type TrussSupport = { node: number; type: 'pinned' | 'rollerX' };
export type Geometry = { nodes: TrussNode[]; bars: TrussBar[]; supports: TrussSupport[] };

export const usesPanels = (shape: ShapeId) => shape !== 'fink';

function fromGenerator(t: Topology, panels: number): Geometry {
  const top = new Set(t.members.flatMap((m, k) => (k < 2 * panels && k % 2 === 1 ? [m.a, m.b] : [])));
  return {
    nodes: t.nodes.map((n, k): TrussNode => ({ x: n.x, z: n.z, chord: k <= panels ? 'bottom' : 'top' })),
    bars: t.members.map((m, k): TrussBar => ({ a: m.a, b: m.b, group: m.role !== 'chord' ? 'web' : k % 2 === 1 && top.has(m.a) ? 'top' : 'bottom' })),
    supports: [{ node: 0, type: 'pinned' }, { node: panels, type: 'rollerX' }],
  };
}

function warren(span: number, height: number, n: number): Geometry {
  const nodes: TrussNode[] = [], bars: TrussBar[] = [];
  for (let k = 0; k <= n; k++) nodes.push({ x: span * k / n, z: 0, chord: 'bottom' });
  for (let k = 0; k < n; k++) nodes.push({ x: span * (k + 0.5) / n, z: height, chord: 'top' });
  for (let k = 0; k < n; k++) bars.push({ a: k, b: k + 1, group: 'bottom' });
  for (let k = 0; k < n - 1; k++) bars.push({ a: n + 1 + k, b: n + 2 + k, group: 'top' });
  for (let k = 0; k < n; k++) bars.push({ a: k, b: n + 1 + k, group: 'web' }, { a: n + 1 + k, b: k + 1, group: 'web' });
  return { nodes, bars, supports: [{ node: 0, type: 'pinned' }, { node: n, type: 'rollerX' }] };
}

function fink(span: number, height: number): Geometry {
  const at = (x: number, z: number, chord: Chord): TrussNode => ({ x: x * span, z: z * height, chord });
  const nodes = [at(0, 0, 'bottom'), at(1 / 3, 0, 'bottom'), at(2 / 3, 0, 'bottom'), at(1, 0, 'bottom'), at(1 / 4, 1 / 2, 'top'), at(1 / 2, 1, 'top'), at(3 / 4, 1 / 2, 'top')];
  const line = (group: Group, ...pairs: [number, number][]) => pairs.map(([a, b]) => ({ a, b, group }));
  return {
    nodes,
    bars: [...line('bottom', [0, 1], [1, 2], [2, 3]), ...line('top', [0, 4], [4, 5], [5, 6], [6, 3]), ...line('web', [4, 1], [1, 5], [5, 2], [2, 6])],
    supports: [{ node: 0, type: 'pinned' }, { node: 3, type: 'rollerX' }],
  };
}

function cantilever(span: number, height: number, n: number): Geometry {
  const nodes: TrussNode[] = [], bars: TrussBar[] = [];
  for (let k = 0; k <= n; k++) nodes.push({ x: span * k / n, z: height, chord: 'top' });
  for (let k = 0; k < n; k++) nodes.push({ x: span * k / n, z: height * k / n, chord: 'bottom' });
  const low = (k: number) => (k === n ? n : n + 1 + k);
  for (let k = 0; k < n; k++) bars.push({ a: k, b: k + 1, group: 'top' }, { a: low(k), b: low(k + 1), group: 'bottom' });
  for (let k = 1; k < n; k++) bars.push({ a: low(k), b: k, group: 'web' }, { a: k - 1, b: low(k), group: 'web' });
  return { nodes, bars, supports: [{ node: 0, type: 'pinned' }, { node: n + 1, type: 'pinned' }] };
}

/** `panels` is even; the shapes are statically determinate, so no bar's force depends on another's size. */
export function shapeGeometry(shape: ShapeId, span: number, height: number, panels: number): Geometry {
  const pinned = { spanM: span, panelsPerHalf: panels / 2, chordContinuity: 'truss', webContinuity: 'truss' } as const;
  switch (shape) {
    case 'pratt': case 'howe': return fromGenerator(generateTruss({ ...pinned, kind: 'pratt', depthM: height, webPattern: shape }), panels);
    case 'gable': return fromGenerator(generateTruss({ ...pinned, kind: 'trapezoidal', endDepthM: 0, riseM: height, webPattern: 'howe' }), panels);
    case 'bowstring': return fromGenerator(generateTruss({ ...pinned, kind: 'arch', archCurve: 'semiArch', endDepthM: 0, riseM: height, webPattern: 'pratt' }), panels);
    case 'warren': return warren(span, height, panels);
    case 'fink': return fink(span, height);
    case 'cantilever': return cantilever(span, height, panels);
  }
}

/** The node drawn at the mirror image of `node` about midspan, or null when there is none or the supports are not symmetric. */
export function mirrorNode(g: Geometry, node: number, span: number): number | null {
  const n = g.nodes[node], tolerance = 1e-6 * Math.max(1, span);
  const held = g.supports.map(r => g.nodes[r.node].x);
  if (!held.every(x => held.some(other => Math.abs(other - (span - x)) <= tolerance))) return null;
  const k = g.nodes.findIndex((m, j) => j !== node && m.chord === n.chord && Math.abs(m.x - (span - n.x)) <= tolerance && Math.abs(m.z - n.z) <= tolerance);
  return k < 0 ? null : k;
}
