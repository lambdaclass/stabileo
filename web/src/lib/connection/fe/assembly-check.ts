/**
 * Whether the joint the engine assembled is the one the layout meant. The engine joins what it
 * finds touching, so stubs that run into each other at a crowded node come out welded wall to
 * wall, and a stub or a plate nothing reaches comes out loose: neither is a connection anyone
 * detailed, and both are refused here by name before an analysis reports on them. Two members
 * welded wall to wall are the joint meant only where a connection states that seam, and every
 * part has to be held to the rest through welds, bolts or seams made one piece.
 */
import type { FeJointGeometry, FeJointInput } from './types';

export function assemblyProblem(input: FeJointInput, geometry: FeJointGeometry): string | null {
  const partOf = new Map(geometry.plates.map((p) => [p.id, p.part]));
  const part = (plate: string) => partOf.get(plate) ?? plate.split('/')[0]!;
  const own = new Set((input.plates ?? []).map((p) => p.id));
  const stated = (a: string, b: string) => (input.weldOverrides ?? []).some((o) => (part(o.part) === a && part(o.to) === b) || (part(o.part) === b && part(o.to) === a));
  const parts = [...input.members.map((m) => m.id), ...own];
  const root = new Map(parts.map((p) => [p, p]));
  const find = (p: string): string => { let r = p; while (root.get(r) !== r && root.has(r)) r = root.get(r)!; return r; };
  const unite = (a: string, b: string) => { if (root.has(a) && root.has(b)) root.set(find(a), find(b)); };

  for (const weld of geometry.welds) {
    const a = part(weld.plate), b = part(weld.to);
    if (!own.has(a) && !own.has(b) && !stated(a, b)) return 'jointFe.unsupported.crowded';
    unite(a, b);
  }
  for (const bolt of geometry.bolts) for (const plate of bolt.plates.slice(1)) unite(part(bolt.plates[0]!), part(plate));
  for (const [a, b] of geometry.joined ?? []) unite(part(a), part(b));
  for (const seam of input.weldOverrides ?? []) if (seam.kind === 'butt') unite(part(seam.part), part(seam.to));
  if (parts.length > 1 && new Set(parts.map(find)).size > 1) return 'jointFe.unsupported.loose';
  return null;
}
