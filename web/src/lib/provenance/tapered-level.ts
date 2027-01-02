type At = { x: number; y: number; z?: number };
type Sized = { b?: number; h?: number };
interface Member {
  type?: string; behaviour?: string; sectionId?: number; nodeI: number; nodeJ: number;
  offset?: { frame?: string }; seat?: unknown; place?: unknown; variableSection?: { sectionJ: number };
}

/** Whether the project places a horizontal member whose two ends have sections of another size: by its level reference, or by the slabs' edges. */
export function taperedOnLevel(e: Member, placement: unknown, nodes: ReadonlyMap<number, At>, sections: ReadonlyMap<number, Sized>): boolean {
  const { reference, edges } = (placement ?? {}) as { reference?: unknown; edges?: unknown };
  const level = reference === 'slabTop' || reference === 'slabAxis';
  if ((!level && !edges) || e.type !== 'frame' || e.behaviour || e.seat || e.place || !e.variableSection || (e.offset && e.offset.frame !== 'global')) return false;
  const a = nodes.get(e.nodeI), b = nodes.get(e.nodeJ), i = sections.get(e.sectionId ?? NaN), j = sections.get(e.variableSection.sectionJ);
  if (!a || !b || !i || !j || Math.abs((a.z ?? 0) - (b.z ?? 0)) > 1e-6 || Math.hypot(b.x - a.x, b.y - a.y) < 1e-6) return false;
  return i.b !== j.b || i.h !== j.h;
}
