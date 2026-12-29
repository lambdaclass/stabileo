/**
 * La Bombonera with its fourth stand: the south stand mirrored onto the north, where the boxes are.
 *
 * The plane y = 0 halves the pitch along its length, with a frame on it
 * (`scripts/build-bombonera.ts`), so the half below it holds the whole south stand and half of each
 * side one. Everything with a node above it goes; everything below it stays and is copied across,
 * sharing the nodes on the plane. The fixture carries no loads: the example states them on the model
 * it opens (`pro-example-fixes.ts`), the completed one included.
 */

type Row = Record<string, unknown> & { id: number };
type Node = Row & { x: number; y: number; z: number };
type Member = Row & { nodeI: number; nodeJ: number };
type Shell = Row & { nodes: number[] };

export interface BomboneraFixture {
  nodes: Node[];
  elements: Member[];
  supports: Array<Row & { nodeId: number }>;
  quads: Shell[];
  plates: Shell[];
  loads: unknown[];
  [k: string]: unknown;
}

const ON_PLANE = 1e-6;
const nextId = (rows: readonly Row[]) => { let n = Math.max(0, ...rows.map((r) => r.id)); return () => ++n; };

export function mirrorBombonera<T extends BomboneraFixture>(src: T): T {
  const kept = new Set(src.nodes.filter((n) => n.y <= ON_PLANE).map((n) => n.id));
  const nodeId = nextId(src.nodes);
  const twin = new Map<number, number>();
  const nodes: Node[] = [];
  for (const n of src.nodes) {
    if (!kept.has(n.id)) continue;
    nodes.push({ ...n });
    twin.set(n.id, n.y < -ON_PLANE ? nodeId() : n.id);
  }
  for (const n of src.nodes) if (kept.has(n.id) && twin.get(n.id) !== n.id) nodes.push({ ...n, id: twin.get(n.id)!, y: -n.y });

  const across = (ids: readonly number[]) => ids.map((i) => twin.get(i)!);
  const below = (ids: readonly number[]) => ids.every((i) => kept.has(i));
  const onPlane = (ids: readonly number[]) => ids.every((i) => twin.get(i) === i);

  const memberId = nextId(src.elements);
  const memberTwin = new Map<number, number>();
  const elements: Member[] = [];
  for (const e of src.elements) {
    if (!below([e.nodeI, e.nodeJ])) continue;
    elements.push({ ...e });
    if (onPlane([e.nodeI, e.nodeJ])) continue;
    const id = memberId();
    memberTwin.set(e.id, id);
    const [nodeI, nodeJ] = across([e.nodeI, e.nodeJ]);
    elements.push({ ...e, id, nodeI: nodeI!, nodeJ: nodeJ! });
  }

  const shells = (rows: readonly Shell[]) => {
    const id = nextId(rows);
    const map = new Map<number, number>();
    const out: Shell[] = [];
    for (const s of rows) {
      if (!below(s.nodes)) continue;
      out.push({ ...s, nodes: [...s.nodes] });
      if (onPlane(s.nodes)) continue;
      const k = id();
      map.set(s.id, k);
      out.push({ ...s, id: k, nodes: across([...s.nodes].reverse()) });
    }
    return { out, map };
  };
  const quads = shells(src.quads);
  const plates = shells(src.plates);

  const supportId = nextId(src.supports);
  const supports = src.supports.filter((s) => kept.has(s.nodeId)).flatMap((s) =>
    twin.get(s.nodeId) === s.nodeId ? [{ ...s }] : [{ ...s }, { ...s, id: supportId(), nodeId: twin.get(s.nodeId)! }]);

  return { ...src, nodes, elements, supports, quads: quads.out, plates: plates.out, loads: [] };
}
