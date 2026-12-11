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

/** The stretch to draw of `total` rows: `[start, limit)`, or from the top and as long when the rows no longer reach `start`. */
export function stretchOf(start: number, limit: number, total: number, first: number): [number, number] {
  return start > 0 && start >= total ? [0, Math.max(first, limit - start)] : [start, limit];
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

function scrolled(node: Element): Element | null {
  for (let at = node.parentElement; at; at = at.parentElement) {
    if (at.scrollHeight > at.clientHeight && /auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  }
  return null;
}

/**
 * The stretch of rows to draw out of `count()`, growing a batch per frame: one budget for a panel
 * of several tables, which take it in order (`slice`).
 */
export function progressiveLimit(count: () => number, first = FIRST_ROWS, more = MORE_ROWS, onDemandPast = Infinity) {
  const unwatched = typeof IntersectionObserver === 'undefined';
  if (unwatched) onDemandPast = Infinity;
  let start = $state(0);
  let limit = $state(first);
  let endSeen = $state(unwatched);
  const stretch = () => stretchOf(start, limit, count(), first);
  const from = () => stretch()[0];
  const upTo = () => stretch()[1];
  $effect(() => {
    const [a, b] = stretch();
    if (a !== start || b !== limit) { start = a; limit = b; }
  });
  $effect(() => {
    const next = nextLimit(upTo(), count(), more, onDemandPast, endSeen);
    if (next === null) return;
    const id = requestAnimationFrame(() => { [start, limit] = [from(), next]; });
    return () => cancelAnimationFrame(id);
  });
  return {
    get limit(): number { return upTo(); },
    /** The index, over every table in order, of the first row drawn. */
    get offset(): number { return from(); },
    /** Whether rows above the drawn ones are left out. */
    get before(): boolean { return from() > 0; },
    /** Whether rows below the drawn ones are left out. */
    get after(): boolean { return upTo() < count(); },
    /** An action for the element after the rows. */
    end: (node: Element) => onScreen(node, (seen) => { endSeen = seen; }),
    /** An action for the element before the rows: coming on screen, it draws a batch above and leaves what was on screen where it was. */
    top: (node: Element) => onScreen(node, (seen) => {
      const at = from();
      if (!seen || at === 0) return;
      const box = scrolled(node);
      const below = box ? box.scrollHeight - box.scrollTop : 0;
      start = Math.max(0, at - more);
      void tick().then(() => { if (box) box.scrollTop = box.scrollHeight - below; });
    }),
    /** The part of `rows` drawn when `before` rows of the tables above it come first. */
    slice<T>(rows: readonly T[], before = 0): readonly T[] {
      const a = Math.max(0, from() - before), b = Math.max(0, upTo() - before);
      return a === 0 && b >= rows.length ? rows : rows.slice(a, b);
    },
    /** Draw the row at `index` (0-based, over every table in order). */
    reach(index: number): void { [start, limit] = stretchWith(from(), upTo(), count(), index, more, onDemandPast); },
  };
}

export function progressiveRows<T>(source: () => readonly T[], first = FIRST_ROWS, more = MORE_ROWS, onDemandPast = Infinity) {
  const budget = progressiveLimit(() => source().length, first, more, onDemandPast);
  return {
    /** The rows drawn so far. */
    get rows(): readonly T[] { return budget.slice(source()); },
    /** The index in the source of the first row drawn. */
    get offset(): number { return budget.offset; },
    get before(): boolean { return budget.before; },
    get after(): boolean { return budget.after; },
    /** Whether every row is drawn. */
    get complete(): boolean { return !budget.before && !budget.after; },
    end: budget.end,
    top: budget.top,
    /** Draw the row at `index` (0-based). */
    reach(index: number): void { budget.reach(index); },
  };
}
