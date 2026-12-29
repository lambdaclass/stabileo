import type { SolverInput3D, SolverSupport3D } from './types-3d';

const holds = (s: SolverSupport3D): boolean =>
  s.rx || s.ry || s.rz || s.rrx || s.rry || s.rrz
  || [s.kx, s.ky, s.kz, s.krx, s.kry, s.krz].some((k) => typeof k === 'number' && k > 0);

/** Every node id a constraint names, whatever its shape: a key that mentions a node, holding an id or a list of them. */
function constraintNodes(value: unknown, underNodeKey = false, out: number[] = []): number[] {
  if (typeof value === 'number') { if (underNodeKey && Number.isInteger(value)) out.push(value); return out; }
  if (Array.isArray(value)) { for (const v of value) constraintNodes(v, underNodeKey, out); return out; }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) constraintNodes(v, underNodeKey || /node/i.test(k), out);
  }
  return out;
}

/**
 * The groups of nodes joined to one another by members, shells, connectors or constraints that
 * no support or spring holds: each moves as a rigid body, and the solve cannot run. Found by a
 * walk over the connections, so it answers at once on a model of any size.
 */
export function floatingParts(input: SolverInput3D): number[][] {
  const parent = new Map<number, number>();
  const find = (n: number): number => {
    let r = n;
    while (parent.get(r) !== undefined && parent.get(r) !== r) r = parent.get(r)!;
    let c = n;
    while (c !== r) { const next = parent.get(c)!; parent.set(c, r); c = next; }
    return r;
  };
  const touch = (n: number) => { if (!parent.has(n)) parent.set(n, n); };
  const join = (ids: readonly number[]) => {
    const known = ids.filter((id) => input.nodes.has(id));
    for (const id of known) touch(id);
    for (let i = 1; i < known.length; i++) {
      const a = find(known[0]!), b = find(known[i]!);
      if (a !== b) parent.set(b, a);
    }
  };
  for (const e of input.elements.values()) join([e.nodeI, e.nodeJ]);
  for (const p of input.plates?.values() ?? []) join(p.nodes);
  for (const q of input.quads?.values() ?? []) join(q.nodes);
  for (const s of input.curvedShells?.values() ?? []) join(s.nodes);
  for (const c of input.connectors?.values() ?? []) join([c.nodeI, c.nodeJ]);
  for (const c of input.constraints ?? []) join(constraintNodes(c));

  const held = new Set<number>();
  for (const s of input.supports.values()) if (parent.has(s.nodeId) && holds(s)) held.add(find(s.nodeId));
  const parts = new Map<number, number[]>();
  for (const n of parent.keys()) {
    const root = find(n);
    if (held.has(root)) continue;
    const part = parts.get(root);
    if (part) part.push(n); else parts.set(root, [n]);
  }
  if (held.size === 0) return [];
  return [...parts.values()].map((p) => p.sort((a, b) => a - b)).sort((a, b) => a[0]! - b[0]!);
}

/** Free degrees of freedom the dense rank check would factor: six per node less the ones a support fixes. */
export function freeDofs3D(input: SolverInput3D): number {
  let fixed = 0;
  for (const s of input.supports.values()) fixed += [s.rx, s.ry, s.rz, s.rrx, s.rry, s.rrz].filter(Boolean).length;
  return input.nodes.size * 6 - fixed;
}
