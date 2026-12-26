import { describe, expect, it } from 'vitest';
import { parseCadDxf } from '../../cad/parse';
import { readCadDoc } from '../sources';
import { writeDxf, type BlockDef, type LayerDef, type Shape } from '../../cad/__tests__/dxf-writer-fixture';
import type { OpeningItem, PlanSheet, Pt } from '../types';

/**
 * One room, outer faces 0..8 × 0..5, walls 0.2 thick on MUROS, and an interior wall at x = 4 (faces
 * 3.95 and 4.05). `south` and `interior` are the gaps left in the south wall (x) and in the
 * interior wall (y); everything else is added per case.
 */
function room(o: { south?: Array<[number, number]>; interior?: Array<[number, number]>; blocks?: BlockDef[]; extra?: Shape[]; layers?: LayerDef[] }): PlanSheet {
  const W = (a: Pt, b: Pt): Shape => ({ t: 'line', layer: 'MUROS', a, b });
  const run = (y: number, x0: number, x1: number, gaps: Array<[number, number]>): Shape[] => {
    const out: Shape[] = [];
    let x = x0;
    for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) { out.push(W([x, y], [g0, y])); x = g1; }
    out.push(W([x, y], [x1, y]));
    return out;
  };
  const vrun = (x: number, y0: number, y1: number, gaps: Array<[number, number]>): Shape[] => {
    const out: Shape[] = [];
    let y = y0;
    for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) { out.push(W([x, y], [x, g0])); y = g1; }
    out.push(W([x, y], [x, y1]));
    return out;
  };
  const south = o.south ?? [], interior = o.interior ?? [];
  const jambs: Shape[] = [...south.flatMap(([a, b]) => [W([a, 0], [a, 0.2]), W([b, 0], [b, 0.2])]), ...interior.flatMap(([a, b]) => [W([3.95, a], [4.05, a]), W([3.95, b], [4.05, b])])];
  const walls: Shape[] = [
    ...run(0, 0, 8, south), ...run(0.2, 0.2, 7.8, south),
    W([8, 0], [8, 5]), W([7.8, 0.2], [7.8, 4.8]), W([0, 5], [8, 5]), W([0.2, 4.8], [7.8, 4.8]), W([0, 0], [0, 5]), W([0.2, 0.2], [0.2, 4.8]),
    ...vrun(3.95, 0.2, 4.8, interior), ...vrun(4.05, 0.2, 4.8, interior), ...jambs,
  ];
  const doc = parseCadDxf(writeDxf({ insunits: 6, layers: [{ name: 'MUROS' }, ...(o.layers ?? [])], blocks: o.blocks, entities: [...walls, ...(o.extra ?? [])] }), 'room.dxf');
  const read = readCadDoc(doc, 'room.dxf');
  if ('refused' in read) throw new Error(read.refused);
  return read.parts[0]!.sheet;
}

const DOOR: BlockDef = { name: 'PUERTA 90', shapes: [{ t: 'line', layer: '0', a: [0, 0], b: [0.9, 0] }, { t: 'arc', layer: '0', c: [0, 0], r: 0.9, a0: 0, a1: 90 }] };
const WINDOW: BlockDef = { name: 'VENTANA', shapes: [{ t: 'line', layer: '0', a: [0, 0], b: [1, 0] }, { t: 'line', layer: '0', a: [0, 0.2], b: [1, 0.2] }] };
const openings = (s: PlanSheet) => s.items.filter((i): i is OpeningItem => i.kind === 'door' || i.kind === 'window');
const mid = (o: OpeningItem): Pt => [(o.a[0] + o.b[0]) / 2, (o.a[1] + o.b[1]) / 2];
const at = (s: PlanSheet, x: number, y: number) => openings(s).filter((o) => Math.hypot(mid(o)[0] - x, mid(o)[1] - y) < 0.3);
/** A door in the south wall's gap from x0, its leaf swinging into the room. */
const doorIn = (x0: number, layer = 'PUERTAS'): Shape => ({ t: 'insert', layer, block: 'PUERTA 90', at: [x0 + 0.9, 0.2], rot: 90 });

describe('openings read from gaps and blocks: the counterexamples', () => {
  it('two doors a short wall apart are two openings, and a door block placed twice on one gap is still one', () => {
    const s = room({ south: [[1, 1.9], [2.2, 3.1]], blocks: [DOOR], layers: [{ name: 'PUERTAS' }], extra: [doorIn(1), doorIn(2.2), doorIn(2.2)] });
    const doors = openings(s).filter((o) => o.kind === 'door');
    expect(doors).toHaveLength(2);
    expect(doors.every((d) => d.certainty === 'read')).toBe(true);
    expect(at(s, 1.45, 0.1)).toHaveLength(1);
    expect(at(s, 2.65, 0.1)).toHaveLength(1);
  });

  it('a sofa\'s arc beside a gap is not a swing: the gap stays a window on the façade, not a door read', () => {
    const sofa: BlockDef = { name: 'SILLON', shapes: [{ t: 'arc', layer: '0', c: [0, 0], r: 0.9, a0: 0, a1: 90 }] };
    const s = room({ south: [[5, 5.9]], blocks: [sofa], layers: [{ name: 'MOBILIARIO' }], extra: [{ t: 'insert', layer: 'MOBILIARIO', block: 'SILLON', at: [5, 0.1] }] });
    expect(at(s, 5.45, 0.1).map((o) => [o.kind, o.certainty])).toEqual([['window', 'inferred']]);
    const bare = room({ south: [[5, 5.9]], extra: [{ t: 'arc', layer: 'A-MOBILIARIO', c: [5, 0.1], r: 0.9, a0: 0, a1: 90 }] });
    expect(at(bare, 5.45, 0.1).map((o) => o.kind)).toEqual(['window']);
  });

  it('a window block in an interior wall\'s gap is a window, read, not the uncertain door a bare interior gap would be', () => {
    const bare = room({ interior: [[2, 3]] });
    expect(at(bare, 4, 2.5).map((o) => [o.kind, o.certainty])).toEqual([['door', 'uncertain']]);
    const s = room({ interior: [[2, 3]], blocks: [WINDOW], layers: [{ name: 'VENTANAS' }], extra: [{ t: 'insert', layer: 'VENTANAS', block: 'VENTANA', at: [4.1, 2], rot: 90 }] });
    expect(at(s, 4, 2.5).map((o) => [o.kind, o.certainty])).toEqual([['window', 'read']]);
  });

  it('a window block over a door\'s swing contradicts it: the opening stays uncertain and says why', () => {
    const s = room({ south: [[1, 1.9]], blocks: [DOOR, WINDOW], layers: [{ name: 'PUERTAS' }, { name: 'VENTANAS' }], extra: [
      { t: 'arc', layer: 'PUERTAS', c: [1.9, 0.2], r: 0.9, a0: 90, a1: 180 },
      { t: 'insert', layer: 'VENTANAS', block: 'VENTANA', at: [1, 0], sx: 0.9, sy: 1 },
    ] });
    const [o] = at(s, 1.45, 0.1);
    expect(o).toMatchObject({ kind: 'door', certainty: 'uncertain', note: 'planRead.note.blockVsSwing|VENTANA' });
  });

  it('a door block and a window block in one gap leave it uncertain, naming both', () => {
    const s = room({ south: [[1, 1.9]], blocks: [DOOR, WINDOW], layers: [{ name: 'PUERTAS' }, { name: 'VENTANAS' }], extra: [doorIn(1), { t: 'insert', layer: 'VENTANAS', block: 'VENTANA', at: [1, 0], sx: 0.9, sy: 1 }] });
    const [o] = at(s, 1.45, 0.1);
    expect(o!.certainty).toBe('uncertain');
    expect(o!.note).toMatch(/^planRead\.note\.blocksDisagree\|/);
  });

  it('a door block on a frozen layer gives no evidence, and nor does one scaled to nothing', () => {
    const hidden = room({ south: [[1, 1.9]], blocks: [DOOR], layers: [{ name: 'PUERTAS', frozen: true }], extra: [doorIn(1)] });
    expect(at(hidden, 1.45, 0.1).map((o) => [o.kind, o.certainty])).toEqual([['window', 'inferred']]);
    const squashed = room({ south: [[1, 1.9]], blocks: [DOOR], layers: [{ name: 'PUERTAS' }], extra: [{ t: 'insert', layer: 'PUERTAS', block: 'PUERTA 90', at: [1.9, 0.2], rot: 90, sx: 0, sy: 0 }] });
    expect(at(squashed, 1.45, 0.1).map((o) => [o.kind, o.certainty])).toEqual([['window', 'inferred']]);
  });

  it('a window block over an unbroken wall is an opening inferred there, never read; one away from every wall is none', () => {
    const s = room({ blocks: [WINDOW], layers: [{ name: 'VENTANAS' }], extra: [
      { t: 'insert', layer: 'VENTANAS', block: 'VENTANA', at: [5, 4.8], sx: 1.2, sy: 1 },
      { t: 'insert', layer: 'VENTANAS', block: 'VENTANA', at: [20, -6] },
    ] });
    const over = at(s, 5.6, 4.9);
    expect(over.map((o) => [o.kind, o.certainty, o.note])).toEqual([['window', 'inferred', 'planRead.note.blockOverWall|VENTANA']]);
    expect(Math.hypot(over[0]!.b[0] - over[0]!.a[0], over[0]!.b[1] - over[0]!.a[1])).toBeCloseTo(1.2, 2);
    expect(openings(s)).toHaveLength(1);
  });

  it('a window block placed twice over an unbroken wall is one opening', () => {
    const twice: Shape = { t: 'insert', layer: 'VENTANAS', block: 'VENTANA', at: [5, 4.8], sx: 1.2, sy: 1 };
    const s = room({ blocks: [WINDOW], layers: [{ name: 'VENTANAS' }], extra: [twice, twice] });
    expect(openings(s)).toHaveLength(1);
  });

  it('a door block\'s closed leaf drawn on a wall layer is not a wall: the gap stays open and is read as a door', () => {
    const leaf: BlockDef = { name: 'D-DOOR', shapes: [{ t: 'line', layer: '0', a: [0, 0], b: [0.9, 0] }, { t: 'line', layer: '0', a: [0, 0.06], b: [0.9, 0.06] }, { t: 'line', layer: '0', a: [0, 0], b: [0, 0.06] }, { t: 'line', layer: '0', a: [0.9, 0], b: [0.9, 0.06] }] };
    const s = room({ south: [[1, 1.9]], blocks: [leaf], extra: [{ t: 'insert', layer: 'MUROS', block: 'D-DOOR', at: [1, 0.07] }] });
    expect(at(s, 1.45, 0.1).map((o) => [o.kind, o.certainty])).toEqual([['door', 'read']]);
    expect(s.items.filter((i) => i.kind === 'wall' && Math.min(i.a[0], i.b[0]) > 0.99 && Math.max(i.a[0], i.b[0]) < 1.91)).toEqual([]);
  });

  it('a door does not open the slab and an opening does not merge two rooms', () => {
    const s = room({ interior: [[2, 2.9]], blocks: [DOOR], layers: [{ name: 'PUERTAS' }], extra: [{ t: 'insert', layer: 'PUERTAS', block: 'PUERTA 90', at: [4.05, 2], rot: 0 }] });
    expect(s.items.filter((i) => i.kind === 'void')).toEqual([]);
    expect(s.items.filter((i) => i.kind === 'room')).toHaveLength(2);
  });

  describe('each tolerance, on both sides', () => {
    const windowAcross = (off: number) => room({ south: [[5, 6]], blocks: [WINDOW], layers: [{ name: 'VENTANAS' }], extra: [{ t: 'insert', layer: 'VENTANAS', block: 'VENTANA', at: [5, 0.2 + off] }] });
    it('a block 0.30 m beside the gap\'s line still names it; one 0.45 m away does not', () => {
      expect(at(windowAcross(0.20), 5.5, 0.1).map((o) => o.certainty)).toEqual(['read']);
      expect(at(windowAcross(0.35), 5.5, 0.1).map((o) => o.certainty)).toEqual(['inferred']);
    });
    const windowAlong = (cover: number) => room({ south: [[5, 6]], blocks: [WINDOW], layers: [{ name: 'VENTANAS' }], extra: [{ t: 'insert', layer: 'VENTANAS', block: 'VENTANA', at: [6 - cover, 0], sx: 1, sy: 1 }] });
    it('a block covering more than half of the gap names it; one covering less than half does not', () => {
      expect(at(windowAlong(0.55), 5.5, 0.1).map((o) => o.certainty)).toEqual(['read']);
      expect(at(windowAlong(0.45), 5.5, 0.1).map((o) => o.certainty)).toEqual(['inferred']);
    });
    const shortOver = (w: number) => room({ blocks: [WINDOW], layers: [{ name: 'VENTANAS' }], extra: [{ t: 'insert', layer: 'VENTANAS', block: 'VENTANA', at: [5, 4.8], sx: w, sy: 1 }] });
    it('over an unbroken wall, a block 0.55 m long is an opening and one 0.45 m long is not', () => {
      expect(openings(shortOver(0.55))).toHaveLength(1);
      expect(openings(shortOver(0.45))).toHaveLength(0);
    });
  });
});
