/** What a draft does to the members of the model it was asked on. */
export interface Footprint {
  added: number;
  changed: number;
  removed: number;
  /** Members left as they were: same ends, section and material. */
  same: number;
  /** The members to look at in the draft: new and changed ones. */
  touched: number[];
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
  return { added, changed, removed: [...was.keys()].filter((id) => !now.has(id)).length, same, touched };
}
