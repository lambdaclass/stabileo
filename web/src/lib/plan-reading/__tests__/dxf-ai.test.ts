import { describe, it, expect } from 'vitest';
import { aiOverDxf, readDxf, stairsFromRooms } from '../sources';
import { unicodeEscapes } from '../../cad/parse';
import { buildDxf, dxfLine } from '../../cad/__tests__/dxf-fixture';
import type { PlanSheet, Pt, RegionItem } from '../types';

const box = (layer: string, x0: number, y0: number, x1: number, y1: number) =>
  [dxfLine(layer, x0, y0, x1, y0), dxfLine(layer, x1, y0, x1, y1), dxfLine(layer, x1, y1, x0, y1), dxfLine(layer, x0, y1, x0, y0)];

function plan(): { sheet: PlanSheet } {
  const walls = [...box('MUROS', 0, 0, 8, 6), ...box('MUROS', 0.15, 0.15, 7.85, 5.85), dxfLine('MUROS', 4, 0.15, 4, 5.85), dxfLine('MUROS', 4.15, 0.15, 4.15, 5.85)];
  const stair = Array.from({ length: 10 }, (_, k) => dxfLine('STAIR', 5, 1 + k * 0.28, 7, 1 + k * 0.28));
  const read = readDxf(buildDxf({ layers: ['MUROS', 'STAIR'], entities: [...walls, ...stair].join('\n') }), 'x.dxf');
  if ('refused' in read) throw new Error('refused');
  return read.parts[0]!;
}

describe('a DXF read by code', () => {
  it('marks a stair drawn on its own layer as a stair outline, apart from the rooms', () => {
    const stairs = plan().sheet.items.filter((i): i is RegionItem => i.kind === 'stair');
    expect(stairs).toHaveLength(1);
    const xs = stairs[0]!.outline.map((p) => p[0]), ys = stairs[0]!.outline.map((p) => p[1]);
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([5, 7, 1, 1 + 9 * 0.28]);
  });
});

describe('the AI reading a picture of a DXF, laid over the code', () => {
  // A 1000 × 750 picture of the 8 × 6 m drawing: 125 px a metre, y down.
  const raster = { width: 1000, height: 750, toSheet: ([x, y]: Pt): Pt => [x / 125, 6 - y / 125] };
  const th = (x: number, y: number) => [Math.round((x * 125 / 1000) * 1000), Math.round(((6 - y) * 125 / 750) * 1000)];

  it('keeps the code walls, names the room the code closed, adds the one it could not, its stair and its doors, in metres', () => {
    const { sheet } = plan();
    const walls = sheet.items.filter((i) => i.kind === 'wall');
    const closed = sheet.items.filter((i): i is RegionItem => i.kind === 'room');
    expect(closed.length).toBeGreaterThan(0);
    const raw = {
      sheet_role: 'plan',
      walls: [{ a: th(0, 0), b: th(8, 0) }],
      rooms: [{ at: th(2, 3), name: 'Living', use: 'living' }],
      regions: [{ kind: 'elevator', outline: [th(4.5, 4.5), th(5.5, 4.5), th(5.5, 5.5), th(4.5, 5.5)] }],
      openings: [{ kind: 'door', a: th(4.07, 2), b: th(4.07, 2.9) }],
      uncertainties: ['La escalera no tiene cota de huella.'],
    };
    const out = aiOverDxf(sheet, raw, raster);
    expect(out.items.filter((i) => i.kind === 'wall')).toEqual(walls);
    const living = out.items.find((i): i is RegionItem => i.kind === 'room' && i.name === 'Living');
    expect(living?.source).toBe('code');
    const lift = out.items.find((i): i is RegionItem => i.kind === 'elevator')!;
    expect(lift.outline[0]![0]).toBeCloseTo(4.5, 2);
    expect(lift.outline[0]![1]).toBeCloseTo(4.5, 2);
    const door = out.items.find((i) => i.kind === 'door') as { a: Pt; b: Pt };
    expect(door.a[0]).toBeCloseTo(4.07, 1);
    expect(out.flags.some((f) => f.text.includes('huella'))).toBe(true);
    expect(out.flags.some((f) => f.text.startsWith('planRead.flag.noScale'))).toBe(false);
    expect(out.scale).toEqual(sheet.scale);
  });

  it('lays a door the AI drew across a wall, hinge to leaf, along that wall, and drops one the code already read', () => {
    const { sheet } = plan();
    const raw = {
      sheet_role: 'plan', walls: [], rooms: [], dimensions: [], uncertainties: [],
      openings: [
        { kind: 'door', a: th(4.07, 1.5), b: th(4.97, 1.5) },
        { kind: 'window', a: th(2, 0.07), b: th(3.2, 0.07) },
        { kind: 'door', a: th(1.5, 3), b: th(2.5, 3) },
      ],
    };
    const coded = { ...sheet, items: [...sheet.items, { id: 'w-code', kind: 'window' as const, a: [2, 0.07] as Pt, b: [3.2, 0.07] as Pt, certainty: 'read' as const, source: 'code' as const }] };
    const out = aiOverDxf(coded, raw, raster);
    const doors = out.items.filter((i) => i.kind === 'door') as Array<{ a: Pt; b: Pt; certainty: string }>;
    const along = doors.find((d) => Math.abs(d.a[0] - d.b[0]) < 1e-6)!;
    expect(along.a[0]).toBeCloseTo(4.075, 2);
    expect(Math.abs(along.b[1] - along.a[1])).toBeCloseTo(0.9, 2);
    expect(doors.find((d) => Math.abs(d.a[1] - 3) < 0.01)!.certainty).toBe('uncertain');
    expect(out.items.filter((i) => i.kind === 'window')).toHaveLength(1);
  });
});

describe('a room read as a stair', () => {
  const sq = (x: number, y: number, w: number): Pt[] => [[x, y], [x + w, y], [x + w, y + w], [x, y + w]];
  it('becomes the stair, or gives way to the stair read inside it', () => {
    const room = { id: 'r1', kind: 'room' as const, outline: sq(0, 0, 4), name: 'escalera', use: 'stair' as const, certainty: 'read' as const, source: 'ai' as const };
    const other = { id: 'r2', kind: 'room' as const, outline: sq(5, 0, 4), name: 'estar', use: 'living' as const, certainty: 'read' as const, source: 'ai' as const };
    const turned = stairsFromRooms([room, other]);
    expect(turned.map((i) => [i.id, i.kind])).toEqual([['r1', 'stair'], ['r2', 'room']]);
    expect((turned[0] as RegionItem).name).toBe('escalera');
    const drawn = { id: 's1', kind: 'stair' as const, outline: sq(1, 1, 2), certainty: 'read' as const, source: 'code' as const };
    expect(stairsFromRooms([room, drawn, other]).map((i) => i.id)).toEqual(['s1', 'r2']);
  });
});

describe('texts of a DXF', () => {
  it('read AutoCAD escapes as the characters they stand for', () => {
    expect(unicodeEscapes('\\U+9910\\U+5385')).toBe('餐厅');
    expect(unicodeEscapes('Dormitorio \\U+00BA2')).toBe('Dormitorio º2');
    expect(unicodeEscapes('plain')).toBe('plain');
});
});
