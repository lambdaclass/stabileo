import { tp } from '../i18n';
import { to2D } from '../geometry/plane-projection';
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import type { DraftFinding } from './draft-check';

interface Held { across: boolean; up: boolean; turn: boolean }

const HOLDS: Record<string, Held> = {
  fixed: { across: true, up: true, turn: true },
  pinned: { across: true, up: true, turn: false },
  rollerX: { across: false, up: true, turn: false },
  rollerZ: { across: true, up: false, turn: false },
  rollerY: { across: true, up: false, turn: false },
};
const GIVES = ['angle', 'kx', 'ky', 'kz', 'dx', 'dz', 'dry', 'dy', 'drz', 'uplift', 'curves', 'plateSpring', 'dofRestraints', 'dofFrame'];

const acts = (v: unknown): boolean => typeof v === 'number' && Math.abs(v) > 1e-9;
const set = (v: unknown): boolean => v !== undefined && v !== null && v !== 0 && v !== false;

type Point = { x: number; y: number };

/** A truss or a frame loads its support nodes as a matter of course (the eaves of a roof truss); on a beam it is a load put where it does nothing. */
function onOneLine(points: Point[]): boolean {
  const o = points[0], far = points.reduce((best, p) => (o && Math.hypot(p.x - o.x, p.y - o.y) > Math.hypot(best.x - o.x, best.y - o.y) ? p : best), o!);
  if (!o) return false;
  const length = Math.hypot(far.x - o.x, far.y - o.y);
  return length > 0 && points.every((p) => Math.abs((p.x - o.x) * (far.y - o.y) - (p.y - o.y) * (far.x - o.x)) <= 1e-6 * length * length);
}

/** In a plane beam, the point loads that sit on a support holding every direction they push in: the support takes them and no member is stressed. */
export function heldLoadFindings(): DraftFinding[] {
  if (uiStore.is3DWorkspace || modelStore.elements.size === 0) return [];
  const holds = new Map<number, Held>();
  for (const s of modelStore.supports.values()) {
    const data = s as unknown as Record<string, unknown>;
    const plain = HOLDS[s.type];
    if (plain && data.isGlobal !== false && !GIVES.some((k) => set(data[k]))) holds.set(s.nodeId, plain);
  }
  if (!holds.size) return [];
  const at = (nodeId: number) => { const n = modelStore.nodes.get(nodeId); return n ? to2D(uiStore.drawPlane2D, n.x, n.y, n.z ?? 0) : null; };
  if (!onOneLine([...modelStore.nodes.keys()].map((id) => at(id)!))) return [];
  const taken = (nodeId: number, across: number, up: number, turn: number): boolean => {
    const h = holds.get(nodeId);
    return !!h && (acts(across) || acts(up) || acts(turn)) && (!acts(across) || h.across) && (!acts(up) || h.up) && (!acts(turn) || h.turn);
  };
  const nodes = new Set<number>();
  let count = 0;
  for (const load of modelStore.loads) {
    const data = load.data as unknown as Record<string, unknown>;
    if (set(data.angle) || set(data.isGlobal)) continue;
    if (load.type === 'nodal') {
      const nodeId = Number(data.nodeId);
      if (taken(nodeId, Number(data.fx ?? 0), Number(data.fz ?? data.fy ?? 0), Number(data.my ?? data.mz ?? 0))) { nodes.add(nodeId); count++; }
    } else if (load.type === 'pointOnElement') {
      const e = modelStore.elements.get(Number(data.elementId));
      const i = e && at(e.nodeI), j = e && at(e.nodeJ);
      if (!e || !i || !j) continue;
      const length = Math.hypot(j.x - i.x, j.y - i.y), a = Number(data.a);
      if (!(length > 0)) continue;
      const nodeId = Math.abs(a) <= 1e-9 * length ? e.nodeI : Math.abs(a - length) <= 1e-9 * length ? e.nodeJ : null;
      if (nodeId === null) continue;
      const c = (j.x - i.x) / length, s = (j.y - i.y) / length, p = Number(data.p ?? 0), px = Number(data.px ?? 0);
      if (taken(nodeId, px * c - p * s, px * s + p * c, Number(data.my ?? data.mz ?? 0))) { nodes.add(nodeId); count++; }
    }
  }
  return count ? [{ severity: 'warning', text: tp('ai.draft.loadOnSupport', { n: count }), count: 1, elementIds: [], nodeIds: [...nodes] }] : [];
}
