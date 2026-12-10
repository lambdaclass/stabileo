/**
 * Whether the joint the engine assembled is the one the layout meant. The engine joins what it
 * finds touching, so stubs that run into each other at a crowded node come out welded wall to
 * wall, and a stub or a plate nothing reaches comes out loose: neither is a connection anyone
 * detailed, and both are refused here by name before an analysis reports on them.
 */
import type { FeJointGeometry, FeJointInput } from './types';

export function assemblyProblem(input: FeJointInput, geometry: FeJointGeometry): string | null {
  const partOf = new Map(geometry.plates.map((p) => [p.id, p.part]));
  const own = new Set((input.plates ?? []).map((p) => p.id));
  const attached = new Set<string>();
  for (const weld of geometry.welds) {
    const a = partOf.get(weld.plate) ?? weld.plate, b = partOf.get(weld.to) ?? weld.to;
    if (!own.has(a) && !own.has(b)) return 'jointFe.unsupported.crowded';
    attached.add(a).add(b);
  }
  for (const bolt of geometry.bolts) for (const plate of bolt.plates) attached.add(partOf.get(plate) ?? plate);
  for (const seam of input.weldOverrides ?? []) if (seam.kind === 'butt') attached.add(seam.part).add(seam.to);
  if (input.foundation) attached.add(input.foundation.plate);
  const parts = [...input.members.map((m) => m.id), ...own];
  if (parts.length > 1 && parts.some((id) => !attached.has(id))) return 'jointFe.unsupported.loose';
  return null;
}
