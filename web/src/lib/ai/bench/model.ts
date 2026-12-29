import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import { PHYSICAL_GROUP_KIND, type PhysicalData } from '../../model/physical/types';

export interface BenchNode { x: number; y: number; z: number }
export interface BenchElement { id: number; nodeI: number; nodeJ: number; type: string }
export interface BenchShell { id: number; nodes: number[] }
export interface BenchGroup { kind: string; typology?: string; elements: number[]; shells: number[] }

/** What the bench reads of a model: geometry, supports, what is loaded and the physical elements, nothing of the store. */
export interface BenchModel {
  nodes: Map<number, BenchNode>;
  elements: BenchElement[];
  shells: BenchShell[];
  supports: Array<{ nodeId: number; type: string }>;
  loaded: { nodes: number[]; elements: number[]; shells: number[] };
  loadCount: number;
  groups: BenchGroup[];
  /** A plane model: what holds it sideways is read in its plane alone. */
  plane?: boolean;
}

const plateKey = (id: number) => -id;

/** The model on the canvas as the bench reads it. Triangular plates take negative ids beside the quads'. */
export function benchModelFromStore(): BenchModel {
  const nodes = new Map<number, BenchNode>();
  // A plane model drawn in XY has x across and y up: read with z up, as a space one, so that one rule says what stands. One drawn in XZ or YZ already keeps its height in z.
  const plane = !uiStore.is3DWorkspace;
  const upIsY = plane && uiStore.drawPlane2D === 'xy';
  for (const n of modelStore.nodes.values()) nodes.set(n.id, upIsY ? { x: n.x, y: 0, z: n.y } : { x: n.x, y: n.y, z: n.z ?? 0 });
  const elements = [...modelStore.elements.values()].map((e) => ({ id: e.id, nodeI: e.nodeI, nodeJ: e.nodeJ, type: e.type }));
  const shells: BenchShell[] = [
    ...[...modelStore.quads.values()].map((q) => ({ id: q.id, nodes: [...q.nodes] })),
    ...[...modelStore.plates.values()].map((p) => ({ id: plateKey(p.id), nodes: [...p.nodes] })),
  ];
  const supports = [...modelStore.supports.values()].map((s) => ({ nodeId: s.nodeId, type: String(s.type) }));
  const loaded = { nodes: [] as number[], elements: [] as number[], shells: [] as number[] };
  for (const l of modelStore.loads) {
    const d = l.data as { nodeId?: number; elementId?: number; quadId?: number; on?: 'plate' };
    if (typeof d.nodeId === 'number') loaded.nodes.push(d.nodeId);
    if (typeof d.elementId === 'number') loaded.elements.push(d.elementId);
    if (typeof d.quadId === 'number') loaded.shells.push(d.on === 'plate' ? plateKey(d.quadId) : d.quadId);
  }
  const groups: BenchGroup[] = [];
  for (const g of modelStore.model.groups.values()) {
    if (g.kind !== PHYSICAL_GROUP_KIND) continue;
    const d = g.data as PhysicalData | undefined;
    if (!d?.kind) continue;
    groups.push({
      kind: String(d.kind), ...(d.typology ? { typology: d.typology } : {}),
      elements: [...(g.members.elements ?? [])],
      shells: [...(g.members.quads ?? []), ...(g.members.plates ?? []).map(plateKey)],
    });
  }
  return { nodes, elements, shells, supports, loaded, loadCount: modelStore.loads.length, groups, plane };
}
