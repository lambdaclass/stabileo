export interface Tally { added: number; changed: number; removed: number }

/** What a draft does to the members of the model it was asked on, and to its supports and loads. */
export interface Footprint {
  added: number;
  changed: number;
  removed: number;
  /** Members left as they were: same ends, section and material. */
  same: number;
  /** The members to look at in the draft: new and changed ones. */
  touched: number[];
  supports: Tally;
  loads: Tally;
}

/** What a draft changes beyond what the person had selected when they asked for it. */
export interface Beyond {
  /** Members that were there, changed or taken out, and were not selected. */
  members: number[];
  /** Supports and loads added, changed or taken out on members and nodes that were not selected. */
  supports: number;
  loads: number;
}

export type Snap = Record<string, unknown>;
type Row = Record<string, unknown>;

export const rows = (s: Snap, key: string): Map<number, Row> => new Map((Array.isArray(s[key]) ? (s[key] as Array<[number, Row]>) : []).map(([id, r]) => [id, r]));
export const text = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([, y]) => y !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))) : x)) ?? '';

/** Members are the same ones only under the same id: an edit keeps ids, a model built again gives new ones to everything. */
export function footprintOf(before: Snap, after: Snap): Footprint {
  const was = rows(before, 'elements'), now = rows(after, 'elements');
  const differs = (key: string) => {
    const a = rows(before, key), b = rows(after, key), memo = new Map<number, boolean>();
    return (id: unknown): boolean => {
      const k = Number(id);
      let out = memo.get(k);
      if (out === undefined) { const x = a.get(k), y = b.get(k); out = x !== y && text(x) !== text(y); memo.set(k, out); }
      return out;
    };
  };
  const node = differs('nodes'), section = differs('sections'), material = differs('materials');
  const touched: number[] = [];
  let added = 0, changed = 0, same = 0;
  for (const [id, e] of now) {
    const old = was.get(id);
    if (!old) { added++; touched.push(id); continue; }
    const moved = node(e.nodeI) || node(e.nodeJ) || section(e.sectionId) || material(e.materialId);
    if (moved || (old !== e && text(old) !== text(e))) { changed++; touched.push(id); } else same++;
  }
  return {
    added, changed, removed: [...was.keys()].filter((id) => !now.has(id)).length, same, touched,
    supports: tally(rows(before, 'supports'), rows(after, 'supports')), loads: tally(loadRows(before), loadRows(after)),
  };
}

const loadRows = (s: Snap): Map<number, Row> => new Map((Array.isArray(s.loads) ? (s.loads as Array<{ data?: Row }>) : [])
  .flatMap((l) => (typeof l?.data?.id === 'number' ? [[l.data.id, l as unknown as Row] as const] : [])));

function differing(was: Map<number, Row>, now: Map<number, Row>): { added: number[]; changed: number[]; removed: number[] } {
  const added: number[] = [], changed: number[] = [];
  for (const [id, row] of now) {
    const old = was.get(id);
    if (!old) added.push(id);
    else if (old !== row && text(old) !== text(row)) changed.push(id);
  }
  return { added, changed, removed: [...was.keys()].filter((id) => !now.has(id)) };
}

function tally(was: Map<number, Row>, now: Map<number, Row>): Tally {
  const d = differing(was, now);
  return { added: d.added.length, changed: d.changed.length, removed: d.removed.length };
}

/**
 * What the draft changes outside the selection it was asked with: members that were there and
 * were not selected, and supports and loads that stand on something that was not. A shell is
 * never in a selection of members and nodes, so a load on one that was there is outside it. New
 * members and shells are not counted: what is added is on no one's selection.
 */
export function beyondSelection(before: Snap, after: Snap, selected: { elements: readonly number[]; nodes: readonly number[] }): Beyond {
  const was = rows(before, 'elements'), now = rows(after, 'elements'), wasNodes = rows(before, 'nodes');
  const members = new Set(selected.elements);
  const nodes = new Set(selected.nodes);
  for (const id of members) for (const end of ['nodeI', 'nodeJ']) { const n = (was.get(id) ?? now.get(id))?.[end]; if (typeof n === 'number') nodes.add(n); }
  const foot = footprintOf(before, after);
  const changed = foot.touched.filter((id) => was.has(id) && !members.has(id));
  const removed = [...was.keys()].filter((id) => !now.has(id) && !members.has(id));
  const stands = (row: Row | undefined): boolean => {
    const d = (row && typeof row.data === 'object' && row.data !== null ? row.data : row) as Row | undefined;
    if (!d) return true;
    if (typeof d.elementId === 'number') return members.has(d.elementId) || !was.has(d.elementId);
    if (typeof d.nodeId === 'number') return nodes.has(d.nodeId) || !wasNodes.has(d.nodeId);
    if (typeof d.quadId === 'number') return !rows(before, d.on === 'plate' ? 'plates' : 'quads').has(d.quadId);
    return false;
  };
  const outside = (a: Map<number, Row>, b: Map<number, Row>): number => {
    const d = differing(a, b);
    return [...d.added, ...d.changed].filter((id) => !stands(b.get(id))).length + d.removed.filter((id) => !stands(a.get(id))).length;
  };
  return {
    members: [...changed, ...removed].sort((x, y) => x - y),
    supports: outside(rows(before, 'supports'), rows(after, 'supports')),
    loads: outside(loadRows(before), loadRows(after)),
  };
}

export const reachesBeyond = (b: Beyond | undefined): boolean => !!b && (b.members.length > 0 || b.supports > 0 || b.loads > 0);
