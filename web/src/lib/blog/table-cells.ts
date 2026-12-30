const LONGEST_FIGURE = 24;

export const isTextCell = (cell: string): boolean => cell.length > LONGEST_FIGURE;

export function isTextColumn(rows: readonly (readonly string[])[], column: number): boolean {
  const filled = rows.map((row) => row[column] ?? '').filter(Boolean);
  return filled.length > 0 && filled.every(isTextCell);
}
