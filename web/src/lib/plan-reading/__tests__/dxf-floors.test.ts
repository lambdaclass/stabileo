import { describe, expect, it } from 'vitest';
import { floorBoxes, floorItems, floorLines, floorOf, floorOrder, floorTitles, lineFloorBoxes } from '../dxf-floors';
import type { Pt, WallItem } from '../types';

const wall = (a: Pt, b: Pt, k = 0): WallItem => ({ id: `w${k}${a}${b}`, kind: 'wall', a, b, bearing: 'unknown', certainty: 'read', source: 'code' });
const rect = (x: number, y: number, w: number, h: number): WallItem[] => [wall([x, y], [x + w, y]), wall([x + w, y], [x + w, y + h]), wall([x + w, y + h], [x, y + h]), wall([x, y + h], [x, y])];
const lines = (ws: WallItem[]) => ws.flatMap((w) => [w.a[0], w.a[1], w.b[0], w.b[1]]);

describe('the place of a floor read from its title', () => {
  it.each([
    ['PLANTA BAJA', 0], ['Planta baja', 0], ['PB', 0], ['Ground floor plan', 0], ['Pavimento térreo', 0], ['Erdgeschoss', 0], ['Rez-de-chaussée', 0],
    ['ENTREPISO', 0.5], ['Mezzanine', 0.5],
    ['1er PISO', 1], ['1° piso', 1], ['Primer piso', 1], ['First floor', 1], ['1st floor', 1], ['Premier étage', 1], ['Primo piano', 1], ['Planta alta', 1], ['Planta tipo', 1], ['Typical floor', 1],
    ['2do piso', 2], ['Segundo piso', 2], ['Second floor plan', 2], ['2nd floor', 2], ['Piso 2', 2], ['Level 2', 2], ['Deuxième étage', 2],
    ['3er piso', 3], ['Tercer piso', 3], ['Third floor', 3], ['3rd floor', 3], ['Nivel 3', 3],
    ['Cuarto piso', 4], ['4th floor', 4], ['Quinto piso', 5], ['12th floor', 12], ['Piso 12', 12],
    ['SUBSUELO', -1], ['Sótano', -1], ['Basement', -1], ['2do subsuelo', -2], ['Subsuelo 2', -2], ['Keller', -1],
    ['Planta de azotea', 1000], ['Roof plan', 1000], ['Terraza', 1000],
    ['{\\fArial|b1;PLANTA ALTA}', 1],
  ])('%s → %s', (title, order) => {
    expect(floorOrder(title)).toBe(order);
  });

  it.each(['CORTE A-A', 'Sección transversal', 'Fachada principal', 'Vista lateral', 'Elevation north', 'Section B', 'Detalle de escalera', 'Cocina', 'ESTAR', 'Escala 1:100', ''])('%s is no floor', (title) => {
    expect(floorOrder(title)).toBeNull();
  });
});

describe('floors drawn on one sheet', () => {
  it('keeps walls close to each other as one floor and finds none in a lone plan', () => {
    expect(floorBoxes([...rect(0, 0, 12, 9), ...rect(13, 0, 8, 9)])).toEqual([]);
    expect(floorBoxes(rect(0, 0, 12, 9))).toEqual([]);
  });

  it('separates plans more than two metres apart, in reading order: the top row first, left to right', () => {
    const boxes = floorBoxes([...rect(40, 0, 12, 9), ...rect(0, 0, 12, 9), ...rect(0, 30, 12, 9), ...rect(20, 30, 12, 9)]);
    expect(boxes.map((b) => b.min)).toEqual([[0, 30], [20, 30], [0, 0], [40, 0]]);
  });

  it('does not take a short or one-way group of walls for a floor, and lays it on the floor nearby', () => {
    const detail = [wall([14.5, 0], [14.5, 3])];
    const boxes = floorBoxes([...rect(0, 0, 12, 9), ...rect(30, 0, 12, 9), ...detail, wall([60, 0], [90, 0])]);
    expect(boxes).toHaveLength(2);
    expect(boxes[0]!.max[0]).toBe(14.5);
  });

  it('a floor of a third of the largest one still counts, less does not', () => {
    expect(floorBoxes([...rect(0, 0, 30, 20), ...rect(50, 0, 10, 7)])).toHaveLength(2);
    expect(floorBoxes([...rect(0, 0, 30, 20), ...rect(50, 0, 5, 4)])).toEqual([]);
  });

  it('separates plans by their lines when no wall was recognised, ignoring a frame around the sheet', () => {
    const plans = [...rect(0, 0, 12, 9), ...rect(0, 3, 6, 3), ...rect(30, 0, 12, 9), ...rect(33, 3, 6, 3)];
    const frame = rect(-5, -5, 55, 20);
    const boxes = lineFloorBoxes(lines([...plans, ...frame]));
    expect(boxes).toHaveLength(2);
    expect(boxes[0]!.min[0]).toBeCloseTo(0, 0);
    expect(boxes[1]!.min[0]).toBeCloseTo(30, 0);
    expect(lineFloorBoxes(lines(rect(0, 0, 12, 9)))).toEqual([]);
    expect(lineFloorBoxes([])).toEqual([]);
    expect(lineFloorBoxes(lines([...plans, ...rect(100, 100, 2, 2)]))).toHaveLength(2);
  });

  it('names each floor by the floor title nearest above or below it, and none by a room name inside', () => {
    const boxes = floorBoxes([...rect(0, 0, 12, 9), ...rect(30, 0, 12, 9)]);
    const titled = floorTitles(boxes, [
      { at: [1, -1.5], value: 'PLANTA BAJA' }, { at: [5, 4], value: 'ESTAR' },
      { at: [31, 10.5], value: 'PLANTA ALTA' }, { at: [31, -20], value: 'AZOTEA' },
    ]);
    expect(titled.map((f) => [f.title, f.order])).toEqual([['PLANTA BAJA', 0], ['PLANTA ALTA', 1]]);
  });

  it('gives each item to the floor it sits on, a grid line to every floor it crosses, and the lines to theirs', () => {
    const boxes = floorBoxes([...rect(0, 0, 12, 9), ...rect(30, 0, 12, 9)]);
    expect(floorOf(boxes, [5, 5])).toBe(0);
    expect(floorOf(boxes, [35, 5])).toBe(1);
    expect(floorOf(boxes, [21, 5])).toBe(-1);
    expect(floorOf(boxes, [13.5, 5])).toBe(0);
    const grid = { id: 'g', kind: 'grid' as const, a: [-2, 4] as Pt, b: [45, 4] as Pt, certainty: 'read' as const, source: 'code' as const };
    const col = { id: 'c', kind: 'column' as const, at: [32, 2] as Pt, certainty: 'read' as const, source: 'code' as const };
    const room = { id: 'r', kind: 'room' as const, outline: [[1, 1], [5, 1], [5, 5], [1, 5]] as Pt[], certainty: 'read' as const, source: 'code' as const };
    expect(floorItems(boxes, [grid, col, room], 0).map((i) => i.id)).toEqual(['g', 'r']);
    expect(floorItems(boxes, [grid, col, room], 1).map((i) => i.id)).toEqual(['g', 'c']);
    expect(floorLines(boxes, [1, 1, 5, 1, 31, 1, 35, 1, 20, 0, 22, 0], 1)).toEqual([31, 1, 35, 1]);
  });
});
