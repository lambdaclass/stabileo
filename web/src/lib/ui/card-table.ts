/** A phone's width, the same one the styles of `styles/card-table.css` answer to. */
export const PHONE_QUERY = '(max-width: 767px)';

const EMPTY = new Set(['', '—', '-']);

export interface CellReading { text: string; span: number; /** It holds something to press or a drawing. */ control?: boolean }

/** Each cell's column name, spans counted, and whether it has nothing to say. */
export function readCells(heads: ReadonlyArray<{ text: string; span: number }>, cells: readonly CellReading[]): Array<{ label: string; empty: boolean }> {
  const names = heads.flatMap((h) => Array.from({ length: h.span }, () => h.text.trim()));
  let col = 0;
  return cells.map((c) => {
    const label = names[col] ?? '';
    col += c.span;
    return { label, empty: !c.control && EMPTY.has(c.text.trim()) };
  });
}

function labelCells(table: HTMLTableElement): void {
  const heads = [...(table.tHead?.rows[0]?.cells ?? [])].map((th) => ({ text: th.textContent ?? '', span: th.colSpan }));
  for (const body of [...table.tBodies, ...(table.tFoot ? [table.tFoot] : [])]) for (const row of body.rows) {
    const cells = [...row.cells];
    if (cells.length === 1 && cells[0]!.colSpan > 1) continue;
    readCells(heads, cells.map((c) => ({ text: c.textContent ?? '', span: c.colSpan, control: !!c.querySelector('input,select,button,svg') }))).forEach((r, i) => {
      const cell = cells[i]!;
      if (cell.dataset.label !== r.label) cell.dataset.label = r.label;
      if (cell.hasAttribute('data-empty') !== r.empty) cell.toggleAttribute('data-empty', r.empty);
    });
  }
}

/**
 * A table whose rows are cards on a phone: its name and status above, and under them every value
 * with its column's name. The rows, their order and what a tap does are the table's own.
 */
export function cardTable(table: HTMLTableElement): { destroy(): void } {
  const phone = window.matchMedia(PHONE_QUERY);
  let frame = 0;
  const later = () => { if (phone.matches && !frame) frame = requestAnimationFrame(() => { frame = 0; labelCells(table); }); };
  const seen = new MutationObserver(later);
  seen.observe(table, { childList: true, subtree: true, characterData: true });
  phone.addEventListener('change', later);
  if (phone.matches) labelCells(table);
  return { destroy() { seen.disconnect(); phone.removeEventListener('change', later); cancelAnimationFrame(frame); } };
}
