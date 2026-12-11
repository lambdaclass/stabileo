import { tick } from 'svelte';

/**
 * Rows drawn in batches: the first ones at once, the rest a batch per frame.
 *
 * A table row is a dozen controls, and a large model's thousands at once held the main thread for
 * the better part of a second whenever its tab opened (Basic's members table on the shed, PRO's
 * members and loads tables on a building of 4,000 members). The first batch fills the panel; the
 * rest follow while the reader is already looking at it.
 *
 * Call it during a component's setup (it owns an effect). `reach(index)` draws at least up to a
 * row, for a row the model asks to bring into view before its batch has come.
 *
 * `progressiveRows` with `onDemandPast`: a table that long draws a stretch of its rows, and more
 * only when an end of the stretch comes on screen. Put `end` on an element after the rows while
 * `after` is true and `top` on one before them while `before` is true; a row's index is its place
 * in `rows` plus `offset`. A building's meshed slabs give the nodes table 8,000 rows of inputs,
 * which held the browser about five seconds to lay out unread.
 */
export const FIRST_ROWS = 30;
export const MORE_ROWS = 100;

/** The limit after one more batch, or null when no batch is due. */
export function nextLimit(limit: number, total: number, more: number, onDemandPast: number, endInView: boolean): number | null {
  if (limit >= total) return null;
  if (limit >= onDemandPast && !endInView) return null;
  return Math.min(total, limit + more);
}

/** The stretch `[start, limit)` that draws row `index`: grown to it when it is near or the table is short, else a batch around it. */
export function stretchWith(start: number, limit: number, total: number, index: number, more: number, onDemandPast: number): [number, number] {
  if (index >= start && index < limit) return [start, limit];
  if (index >= limit && (total <= onDemandPast || index < limit + more)) return [start, index + 1];
  if (index < start && index >= start - more) return [index, limit];
  const half = Math.floor(more / 2);
  return [Math.max(0, index - half), Math.min(total, index + half + 1)];
}

function onScreen(node: Element, set: (seen: boolean) => void): { destroy(): void } {
  if (typeof IntersectionObserver === 'undefined') return { destroy() {} };
  const watch = new IntersectionObserver((entries) => set(entries[entries.length - 1]!.isIntersecting));
  watch.observe(node);
  return { destroy() { watch.disconnect(); set(false); } };
}

/**
 * How many rows to draw, growing a batch per frame up to `count()`: one budget for a panel of
 * several tables, which take it in order (`slice`).
 */
export function progressiveLimit(count: () => number, first = FIRST_ROWS, more = MORE_ROWS) {
  let limit = $state(first);
  $effect(() => {
    const total = count();
    if (limit >= total) return;
    const id = requestAnimationFrame(() => { limit = Math.min(total, limit + more); });
    return () => cancelAnimationFrame(id);
  });
  return {
    get limit(): number { return limit; },
    /** The part of `rows` drawn when `before` rows of the tables above it come first. */
    slice<T>(rows: readonly T[], before = 0): readonly T[] {
      const n = Math.max(0, limit - before);
      return n >= rows.length ? rows : rows.slice(0, n);
    },
    /** Draw at least the rows up to `index` (0-based, over every table in order). */
    reach(index: number): void { if (index >= limit) limit = index + 1; },
  };
}

export function progressiveRows<T>(source: () => readonly T[], first = FIRST_ROWS, more = MORE_ROWS, onDemandPast = Infinity) {
  const unwatched = typeof IntersectionObserver === 'undefined';
  if (unwatched) onDemandPast = Infinity;
  let start = $state(0);
  let limit = $state(first);
  let endSeen = $state(unwatched);
  const from = () => (start < source().length ? start : 0);
  $effect(() => {
    const next = nextLimit(limit, source().length, more, onDemandPast, endSeen);
    if (next === null) return;
    const id = requestAnimationFrame(() => { limit = next; });
    return () => cancelAnimationFrame(id);
  });
  return {
    /** The rows drawn so far. */
    get rows(): readonly T[] {
      const all = source(), at = from();
      return at === 0 && limit >= all.length ? all : all.slice(at, limit);
    },
    /** The index in the source of the first row drawn. */
    get offset(): number { return from(); },
    /** Whether rows above the drawn ones are left out. */
    get before(): boolean { return from() > 0; },
    /** Whether rows below the drawn ones are left out. */
    get after(): boolean { return limit < source().length; },
    /** Whether every row is drawn. */
    get complete(): boolean { return from() === 0 && limit >= source().length; },
    /** An action for the element after the rows. */
    end: (node: Element) => onScreen(node, (seen) => { endSeen = seen; }),
    /** An action for the element before the rows: coming on screen, it draws a batch above and keeps the row that was first where it was. */
    top: (node: Element) => onScreen(node, (seen) => {
      const at = from();
      if (!seen || at === 0) return;
      const first = node.nextElementSibling;
      start = Math.max(0, at - more);
      void tick().then(() => first?.scrollIntoView({ block: 'start' }));
    }),
    /** Draw the row at `index` (0-based). */
    reach(index: number): void { [start, limit] = stretchWith(from(), limit, source().length, index, more, onDemandPast); },
  };
}
