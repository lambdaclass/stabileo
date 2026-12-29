import { clamp, snap } from '../kit/frame';
import { LIMITS, MAX_BARS, MAX_NODES } from './state';
import { mirrorNode, type Geometry, type Group } from './shapes';

type Spot = { x: number; z: number };

/** `node` taken to `to`, and its mirror image with it. A node on the axis of symmetry stays on it. */
export function moveNode(g: Geometry, node: number, to: Spot, span: number, symmetric: boolean, step: number): Geometry {
  const levels = [...new Set(g.nodes.flatMap((n, k) => (k === node ? [] : [n.z])))];
  const columns = g.nodes.flatMap((n, k) => (k === node ? [] : [n.x]));
  const central = symmetric && Math.abs(g.nodes[node].x - span / 2) < 1e-6 * span;
  const twin = symmetric && !central ? mirrorNode(g, node, span) : null;
  const x = central ? span / 2 : clamp(snap(to.x, step, columns, 0.6 * step), -span, 2 * span);
  const z = clamp(snap(to.z, step, levels, 0.6 * step), -LIMITS.height[1], 2 * LIMITS.height[1]);
  return { ...g, nodes: g.nodes.map((n, k) => (k === node ? { ...n, x, z } : k === twin ? { ...n, x: span - x, z } : n)) };
}

const joins = (g: Geometry, a: number, b: number) => g.bars.findIndex(bar => (bar.a === a && bar.b === b) || (bar.a === b && bar.b === a));

function groupBetween(g: Geometry, a: number, b: number): Group {
  const [p, q] = [g.nodes[a], g.nodes[b]];
  return p.chord !== q.chord ? 'web' : p.chord;
}

/** A bar between two nodes, or the truss as it was when they are joined already or there is no room for more. */
export function addBar(g: Geometry, a: number, b: number): Geometry {
  if (a === b || joins(g, a, b) >= 0 || g.bars.length >= MAX_BARS) return g;
  return { ...g, bars: [...g.bars, { a, b, group: groupBetween(g, a, b) }] };
}

/** A new node joined to `from`, on the chord nearer to it. */
export function addNode(g: Geometry, from: number, at: Spot, step: number): Geometry {
  if (g.nodes.length >= MAX_NODES) return g;
  const heights = (chord: 'top' | 'bottom') => { const zs = g.nodes.filter(n => n.chord === chord).map(n => n.z); return zs.length ? zs.reduce((s, z) => s + z, 0) / zs.length : 0; };
  const spot = { x: snap(at.x, step), z: snap(at.z, step) };
  const chord = Math.abs(spot.z - heights('top')) <= Math.abs(spot.z - heights('bottom')) ? 'top' as const : 'bottom' as const;
  return addBar({ ...g, nodes: [...g.nodes, { ...spot, chord }] }, from, g.nodes.length);
}

/** Without bar `k`, and without the nodes it leaves loose unless they are supports. */
export function removeBar(g: Geometry, k: number): Geometry {
  return dropLoose({ ...g, bars: g.bars.filter((_, j) => j !== k) });
}

/** Without a node and its bars; a support stays. */
export function removeNode(g: Geometry, node: number): Geometry {
  if (g.supports.some(s => s.node === node)) return g;
  return dropLoose({ ...g, bars: g.bars.filter(b => b.a !== node && b.b !== node) });
}

function dropLoose(g: Geometry): Geometry {
  const held = new Set([...g.bars.flatMap(b => [b.a, b.b]), ...g.supports.map(s => s.node)]);
  if (held.size === g.nodes.length) return g;
  const index = new Map<number, number>();
  const nodes = g.nodes.filter((_, k) => held.has(k) && index.set(k, index.size));
  const at = (k: number) => index.get(k)!;
  return { nodes, bars: g.bars.map(b => ({ ...b, a: at(b.a), b: at(b.b) })), supports: g.supports.map(s => ({ ...s, node: at(s.node) })) };
}
