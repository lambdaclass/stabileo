const LONGEST_FIGURE = 24;
const WIDE = /[\u1100-\u115f\u2e80-\u9fff\uac00-\ud7a3\uf900-\ufaff\uff00-\uff60]/g;

const width = (cell: string): number => cell.length + (cell.match(WIDE)?.length ?? 0);

export const isTextCell = (cell: string): boolean => width(cell) > LONGEST_FIGURE;

export function isTextColumn(rows: readonly (readonly string[])[], column: number): boolean {
  const filled = rows.map((row) => row[column] ?? '').filter(Boolean);
  return filled.length > 0 && filled.every(isTextCell);
}
