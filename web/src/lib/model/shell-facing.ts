/**
 * Which way a shell faces. A slab's, a stair's or a ramp's shell has its local z up, whatever order
 * its outline was drawn in: what reads a slab's moments in plan (the panel reading, its design)
 * takes local z as up, so a shell facing down read sagging as hogging.
 */
type P = { x: number; y: number; z?: number };

/** Newell's normal of a loop of points, unnormalised. */
function newell(pts: readonly P[]): [number, number, number] {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
    const az = a.z ?? 0, bz = b.z ?? 0;
    nx += (a.y - b.y) * (az + bz); ny += (az - bz) * (a.x + b.x); nz += (a.x - b.x) * (a.y + b.y);
  }
  return [nx, ny, nz];
}

/** Whether a shell through these points faces down: not upright, its normal below the horizontal. */
export function facesDown(pts: readonly P[]): boolean {
  const [nx, ny, nz] = newell(pts);
  const l = Math.hypot(nx, ny, nz);
  return l > 1e-12 && nz < -1e-3 * l;
}

/** The same shell facing the other way, its first node kept: [n0, n3, n2, n1] or [n0, n2, n1]. */
export function turned<T>(nodes: readonly T[]): T[] {
  return [nodes[0]!, ...nodes.slice(1).reverse()];
}

/** Where each of a turned shell's corners was: the new corner k is the old `from[k]`. */
export const turnedIndex = (n: number): number[] => turned(Array.from({ length: n }, (_, i) => i));

type Snap = {
  nodes: Array<[number, P]>;
  quads?: Array<[number, { nodes: number[]; offset?: { frame: string; x: number; y: number; z: number } }]>;
  plates?: Array<[number, { nodes: number[]; offset?: { frame: string; x: number; y: number; z: number } }]>;
  loads: Array<{ type: string; data: Record<string, unknown> }>;
  groups?: Array<[number, { kind: string; members: { quads?: number[]; plates?: number[] }; data?: Record<string, unknown> }]>;
};

/**
 * A stored project's slab, stair and ramp shells that face down, turned up in place: their corners
 * reordered, and what is stated in their corners' order or their own axes carried with them (a
 * load's corner values, a load along local z, a thermal gradient, a local offset). Returns how
 * many shells turned.
 */
export function turnSlabShellsUp(s: Snap): number {
  const nodes = new Map(s.nodes);
  const kinds = new Set(['slab', 'stair', 'ramp']);
  const wanted = { quads: new Set<number>(), plates: new Set<number>() };
  for (const [, g] of s.groups ?? []) {
    if (g.kind !== 'physicalMember' || !kinds.has(String(g.data?.kind))) continue;
    for (const q of g.members.quads ?? []) wanted.quads.add(q);
    for (const p of g.members.plates ?? []) wanted.plates.add(p);
  }
  let n = 0;
  for (const [kind, list] of [['quads', s.quads ?? []], ['plates', s.plates ?? []]] as const) {
    for (const [id, sh] of list) {
      if (!wanted[kind].has(id)) continue;
      const pts = sh.nodes.map((k) => nodes.get(k));
      if (pts.some((p) => !p) || !facesDown(pts as P[])) continue;
      const from = turnedIndex(sh.nodes.length);
      sh.nodes = turned(sh.nodes);
      // New local x lies along the old y, new y along the old x, new z against the old z.
      if (sh.offset?.frame === 'local') sh.offset = { ...sh.offset, x: sh.offset.y, y: sh.offset.x, z: -sh.offset.z };
      const on = kind === 'plates' ? 'plate' : undefined;
      for (const l of s.loads) {
        const d = l.data as { quadId?: number; on?: string; qNodes?: number[]; frame?: string; q?: number; dtGradient?: number };
        if (d.quadId !== id || d.on !== on) continue;
        if (l.type === 'surface3d') {
          if (d.qNodes) d.qNodes = from.map((k) => d.qNodes![k]!);
          if (d.frame === 'local') { if (d.q !== undefined) d.q = -d.q; if (d.qNodes) d.qNodes = d.qNodes.map((v) => -v); }
        }
        if (l.type === 'thermalQuad3d' && d.dtGradient !== undefined) d.dtGradient = -d.dtGradient;
      }
      n++;
    }
  }
  return n;
}
