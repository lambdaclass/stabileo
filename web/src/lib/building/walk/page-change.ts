/** A page in greys, 0 black to 255 white, row by row. */
export interface Grey { width: number; height: number; data: Uint8Array | Uint8ClampedArray }

const COLUMNS = 64, SLACK = 2, INK = 150, LEAST = 3;
export const GREY_WIDTH = COLUMNS * 16;

/** The cells of the newer page with a line the older has not, or without one it had. A line may be off by two dots, as two prints of one drawing are. */
export function changedCells(before: Grey, after: Grey): string {
  const side = after.width / COLUMNS, rows = Math.max(1, Math.ceil(after.height / side)), counts = new Uint16Array(COLUMNS * rows);
  const near = (g: Grey, x: number, y: number) => {
    for (let j = Math.max(0, y - SLACK); j <= Math.min(g.height - 1, y + SLACK); j++) for (let i = Math.max(0, x - SLACK); i <= Math.min(g.width - 1, x + SLACK); i++) if (g.data[j * g.width + i]! < INK + 50) return true;
    return false;
  };
  const only = (a: Grey, b: Grey) => {
    for (let y = 0; y < Math.min(a.height, after.height); y++) for (let x = 0; x < a.width; x++) {
      if (a.data[y * a.width + x]! < INK && !near(b, x, y)) counts[Math.min(rows - 1, Math.floor(y / side)) * COLUMNS + Math.min(COLUMNS - 1, Math.floor(x / side))]!++;
    }
  };
  only(after, before); only(before, after);
  let out = '';
  for (let i = 0; i < counts.length; i += 4) out += [0, 1, 2, 3].reduce((n, k) => n | ((counts[i + k] ?? 0) >= LEAST ? 1 << k : 0), 0).toString(16);
  return out;
}

/** What changed in either of two steps. */
export const eitherChanged = (a: string, b: string): string => [...(a.length > b.length ? a : b)].map((_, i) => (parseInt(a[i] ?? '0', 16) | parseInt(b[i] ?? '0', 16)).toString(16)).join('');

const cell = (cells: string, x: number, y: number): boolean => { const i = y * COLUMNS + x; return x >= 0 && x < COLUMNS && y >= 0 && ((parseInt(cells[i >> 2] ?? '0', 16) >> (i & 3)) & 1) === 1; };
/** Whether the page changed within a cell and a half of a point, given in widths of the page. */
export function changedAt(cells: string, x: number, y: number): boolean {
  const cx = Math.floor(x * COLUMNS), cy = Math.floor(y * COLUMNS);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (cell(cells, cx + i, cy + j)) return true;
  return false;
}
/** The changed cells as squares, in widths of the page. */
export function changedSquares(cells: string): Array<{ x: number; y: number; side: number }> {
  const out: Array<{ x: number; y: number; side: number }> = [];
  for (let i = 0; i < cells.length * 4; i++) if (cell(cells, i % COLUMNS, Math.floor(i / COLUMNS))) out.push({ x: (i % COLUMNS) / COLUMNS, y: Math.floor(i / COLUMNS) / COLUMNS, side: 1 / COLUMNS });
  return out;
}
