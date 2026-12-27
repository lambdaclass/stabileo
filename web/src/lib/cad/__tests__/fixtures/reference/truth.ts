/**
 * What the reference drawings hold, written by hand from the plan they were drawn from
 * (`web/scripts/cad-reference/Program.cs`), never from what a reader returns. Metres, y up, in the
 * frame of the house; `houseInBlock` lays that frame at (100, 50) turned 30°.
 */

export type P = [number, number];

export const HOUSE = {
  outer: { min: [0, 0] as P, max: [10, 6] as P },
  walls: [
    { a: [0.1, 0.1] as P, b: [9.9, 0.1] as P, thickness: 0.2, gaps: [[2, 3], [7, 8.2]] },
    { a: [9.9, 0.1] as P, b: [9.9, 5.9] as P, thickness: 0.2, gaps: [[2, 3.5]] },
    { a: [0.1, 5.9] as P, b: [9.9, 5.9] as P, thickness: 0.2, gaps: [[1.5, 2.7]] },
    { a: [0.1, 0.1] as P, b: [0.1, 5.9] as P, thickness: 0.2, gaps: [] },
    { a: [6, 0.2] as P, b: [6, 5.8] as P, thickness: 0.15, gaps: [[2, 2.9]] },
  ],
  openings: [
    { kind: 'door' as const, centre: [6, 2.45] as P, width: 0.9, block: 'PUERTA 80', swing: true },
    { kind: 'door' as const, centre: [2.5, 0.1] as P, width: 1.0, block: 'D-DOOR', swing: false },
    { kind: 'window' as const, centre: [7.6, 0.1] as P, width: 1.2, block: 'VENTANA', swing: false },
    { kind: 'window' as const, centre: [9.9, 2.75] as P, width: 1.5, block: 'WINDOW-150', swing: false },
    { kind: 'window' as const, centre: [2.1, 5.9] as P, width: 1.2, block: 'VENTANA', swing: false },
  ],
  /** The legend's window symbol, far from the building: a symbol, not an opening. */
  legendSymbol: { block: 'VENTANA', at: [20, -5] as P },
  columns: [
    { at: [0.15, 0.15] as P, b: 0.3, h: 0.3 },
    { at: [9.85, 0.15] as P, b: 0.3, h: 0.3 },
    { at: [0.15, 5.85] as P, b: 0.3, h: 0.3 },
    { at: [9.85, 5.85] as P, b: 0.3, h: 0.3 },
  ],
  rooms: [
    { label: 'ESTAR', at: [2.5, 4.5] as P, centreline: { min: [0.1, 0.1] as P, max: [6, 5.9] as P }, netArea: 5.725 * 5.6, centrelineArea: 5.9 * 5.8 },
    { label: 'DORMITORIO', at: [7.5, 1.5] as P, centreline: { min: [6, 0.1] as P, max: [9.9, 5.9] as P }, netArea: 3.725 * 5.6, centrelineArea: 3.9 * 5.8 },
  ],
  texts: ['ESTAR', 'DORMITORIO', 'REFERENCIAS', 'Ñandú: baño, sí'],
  /** A line on a frozen layer across the living room: not drawn, so it splits nothing. */
  frozenLayer: 'A-OCULTA',
  layers: ['0', 'A-MUROS', 'A-PUERTAS', 'A-VENTANAS', 'A-TEXTO', 'S-COLUMNAS', 'A-MOBILIARIO', 'A-OCULTA', 'A-LEYENDA', 'A-NOTAS'],
  /** Model-space inserts once each array copy counts: core, door, 3 windows, 4 columns, 2 pieces of furniture, the legend's symbol. */
  modelInserts: 12,
  /** Wall-face lines: 24 in the model space and 6 in the interior-wall block. */
  wallFaceLines: { model: 24, core: 6 },
};

/** The house of `HOUSE` as `house-in-block-AC1032.dwg` lays it: turned 30° about its origin, then moved to (100, 50). */
export function inBlock(p: P): P {
  const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6);
  return [100 + p[0] * c - p[1] * s, 50 + p[0] * s + p[1] * c];
}

export const TWO_STOREYS = {
  floors: [
    { title: 'PLANTA BAJA', dx: 0, room: 'ESTAR' },
    { title: 'PLANTA ALTA', dx: 15, room: 'DORMITORIO' },
  ],
  outer: { min: [0, 0] as P, max: [8, 6] as P },
  wallThickness: 0.2,
  columns: [[0.1, 0.1], [4, 0.1], [7.9, 0.1], [0.1, 5.9], [4, 5.9], [7.9, 5.9]] as P[],
  columnSide: 0.25,
  /** The lower storey's straight stair, 12 treads of 0.25 m, and the void over it in the upper storey. */
  stair: { min: [5, 1.5] as P, max: [6.2, 4.5] as P, treads: 12, going: 0.25 },
  void: { min: [5, 1.5] as P, max: [6.2, 4.5] as P },
  door: { centre: [1.45, 0.1] as P, width: 0.9 },
};

/** Files, unit each is written in, and the unit its header declares. */
export const FILES = [
  { file: 'house-AC1015.dwg', version: 'AC1015', drawn: 'm', declared: 'm' },
  { file: 'house-AC1018.dwg', version: 'AC1018', drawn: 'm', declared: 'm' },
  { file: 'house-AC1024.dwg', version: 'AC1024', drawn: 'm', declared: 'm' },
  { file: 'house-AC1032.dwg', version: 'AC1032', drawn: 'm', declared: 'm' },
  { file: 'house-AC1018.dxf', version: 'AC1018', drawn: 'm', declared: 'm' },
  { file: 'house-mm-AC1018.dwg', version: 'AC1018', drawn: 'mm', declared: 'mm' },
  { file: 'house-in-AC1032.dwg', version: 'AC1032', drawn: 'in', declared: 'in' },
  { file: 'house-lying-mm-AC1018.dwg', version: 'AC1018', drawn: 'm', declared: 'mm' },
  { file: 'house-in-block-AC1032.dwg', version: 'AC1032', drawn: 'm', declared: 'm' },
  { file: 'two-storeys-AC1032.dwg', version: 'AC1032', drawn: 'm', declared: 'm' },
  { file: 'two-storeys-AC1018.dxf', version: 'AC1018', drawn: 'm', declared: 'm' },
] as const;
