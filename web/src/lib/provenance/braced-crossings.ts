import { COLLINEAR_COS } from '../engine/steel/unbraced-length';

type At = { x: number; y: number; z?: number };
type Member = { id: number; type?: string; nodeI: number; nodeJ: number; sectionId?: number; bracing?: { top?: unknown; bottom?: unknown } };

/** Two members in line state the same flange and another no lighter, not upright, frames in between them: their unbraced length was cut there. */
export function bracedAtHeavierCrossing(members: readonly Member[], nodes: ReadonlyMap<number, At>, sections: ReadonlyMap<number, { a?: number }>): boolean {
  const braced = members.filter((e) => e.type === 'frame' && (e.bracing?.top !== undefined || e.bracing?.bottom !== undefined));
  if (braced.length < 2) return false;
  const at = new Map<number, Member[]>(), of = new Map<number, Member[]>();
  for (const e of braced) for (const n of [e.nodeI, e.nodeJ]) of.set(n, [...(of.get(n) ?? []), e]);
  for (const e of members) for (const n of [e.nodeI, e.nodeJ]) if ((of.get(n)?.length ?? 0) > 1) at.set(n, [...(at.get(n) ?? []), e]);
  const along = (e: Member) => {
    const a = nodes.get(e.nodeI), b = nodes.get(e.nodeJ), d = a && b ? [b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)] : [0, 0, 0], L = Math.hypot(...d);
    return d.map((v) => (L > 0 ? v / L : 0));
  };
  const area = (e: Member) => (e.sectionId === undefined ? undefined : sections.get(e.sectionId)?.a) ?? Infinity;
  return [...at].some(([n, here]) => of.get(n)!.some((p, i, both) => both.slice(i + 1).some((q) => {
    if (!(['top', 'bottom'] as const).some((f) => p.bracing?.[f] !== undefined && q.bracing?.[f] !== undefined)) return false;
    const u = along(p), v = along(q);
    if (Math.abs(u.reduce((t, x, k) => t + x * v[k]!, 0)) < COLLINEAR_COS) return false;
    return here.some((r) => { const w = along(r); return r !== p && r !== q && area(r) >= Math.min(area(p), area(q)) && Math.abs(w[2]!) <= Math.hypot(w[0]!, w[1]!); });
  })));
}
