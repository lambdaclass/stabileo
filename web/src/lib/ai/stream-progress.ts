export interface DraftCounts {
  levels: number;
  columns: number;
  walls: number;
  beams: number;
  slabs: number;
  stairs: number;
  nodes: number;
  elements: number;
}

const KINDS = ['levels', 'columns', 'walls', 'beams', 'slabs', 'stairs', 'nodes', 'elements'] as const;

export const emptyCounts = (): DraftCounts => ({ levels: 0, columns: 0, walls: 0, beams: 0, slabs: 0, stairs: 0, nodes: 0, elements: 0 });

/** Every list under one of the kinds' names, at any depth, adds its length; a building's levels nest their own lists. */
export function countDraft(input: unknown): DraftCounts {
  const out = emptyCounts();
  const walk = (v: unknown, depth: number): void => {
    if (depth > 6 || v === null || typeof v !== 'object') return;
    if (Array.isArray(v)) { for (const x of v) walk(x, depth + 1); return; }
    for (const [k, x] of Object.entries(v)) {
      // A beam's or slab's own `levels` is a list of names, not of levels to count.
      if (Array.isArray(x) && (KINDS as readonly string[]).includes(k) && x.some((e) => e !== null && typeof e === 'object')) out[k as keyof DraftCounts] += x.length;
      walk(x, depth + 1);
    }
  };
  walk(input, 0);
  return out;
}

export const countedTotal = (c: DraftCounts): number => KINDS.reduce((n, k) => n + (k === 'levels' ? 0 : c[k]), 0);
