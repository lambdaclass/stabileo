import { describe, expect, it } from 'vitest';
import { readDxf } from '../sources';
import { floorOrder } from '../dxf-floors';
import { alignReading, alignTo, alignmentUnchecked, readingFrames } from '../align';
import { initialLevels } from '../levels';
import { structurePrompt } from '../to-structure';
import { buildDxf, dxfLine, dxfText } from '../../cad/__tests__/dxf-fixture';
import type { PlanReading, PlanSheet, Pt, WallItem } from '../types';

const box = (x0: number, y0: number, x1: number, y1: number) =>
  [dxfLine('MUROS', x0, y0, x1, y0), dxfLine('MUROS', x1, y0, x1, y1), dxfLine('MUROS', x1, y1, x0, y1), dxfLine('MUROS', x0, y1, x0, y0)];
/** A walled house of 12 × 9 m at (x, y), with one inner wall at `inner` m from its left side. */
const house = (x: number, y: number, inner: number) => [
  ...box(x, y, x + 12, y + 9), ...box(x + 0.15, y + 0.15, x + 11.85, y + 8.85),
  dxfLine('MUROS', x + inner, y + 0.15, x + inner, y + 8.85), dxfLine('MUROS', x + inner + 0.15, y + 0.15, x + inner + 0.15, y + 8.85),
];

function parts(entities: string[]) {
  const read = readDxf(buildDxf({ layers: ['MUROS', 'TEXTOS'], entities: entities.join('\n') }), 'casa.dxf');
  if ('refused' in read) throw new Error('refused');
  return read.parts;
}

describe('a DXF with several floors drawn side by side', () => {
  it('becomes one sheet per floor, in the order their titles give, each with its own walls and lines', () => {
    const p = parts([...house(0, 0, 5), dxfText('TEXTOS', 0, -2, 'PLANTA ALTA'), ...house(30, 0, 7), dxfText('TEXTOS', 30, -2, 'PLANTA BAJA')]);
    expect(p.map((x) => x.sheet.name)).toEqual(['casa.dxf · PLANTA BAJA', 'casa.dxf · PLANTA ALTA']);
    expect(p.map((x) => x.sheet.levelHint?.name)).toEqual(['PLANTA BAJA', 'PLANTA ALTA']);
    const xs = (s: PlanSheet) => s.items.flatMap((i) => (i.kind === 'wall' ? [i.a[0], i.b[0]] : []));
    expect(Math.min(...xs(p[0]!.sheet))).toBeGreaterThanOrEqual(29);
    expect(Math.max(...xs(p[1]!.sheet))).toBeLessThanOrEqual(13);
    expect(p[0]!.sheet.flags.map((f) => f.text)).toContain('planRead.flag.floorsSplit|2');
    expect(p.every((x) => x.sheet.role === 'plan' && x.sheet.source.part !== undefined)).toBe(true);
    const lines = p[1]!.sheet.source.lines!;
    for (let i = 0; i < lines.length; i += 2) expect(lines[i]!).toBeLessThan(16);
  });

  it('keeps a drawing of one floor as one sheet, as before', () => {
    const p = parts(house(0, 0, 5));
    expect(p).toHaveLength(1);
    expect(p[0]!.sheet.name).toBe('casa.dxf');
    expect(p[0]!.sheet.source.part).toBeUndefined();
  });

  it('reads the place of a floor from its title, and nothing from a section or an elevation', () => {
    expect(floorOrder('PLANTA BAJA')).toBe(0);
    expect(floorOrder('1er PISO')).toBe(1);
    expect(floorOrder('Second floor plan')).toBe(2);
    expect(floorOrder('Architectural plan first floor')).toBe(1);
    expect(floorOrder('SUBSUELO 2')).toBe(-2);
    expect(floorOrder('Planta de azotea')).toBe(1000);
    expect(floorOrder('CORTE A-A')).toBeNull();
    expect(floorOrder('Fachada principal')).toBeNull();
    expect(floorOrder('Cocina')).toBeNull();
  });
});

function sheetOf(walls: Array<[Pt, Pt]>, extra: PlanSheet['items'] = []): PlanSheet {
  return {
    id: `s${Math.round(walls[0]![0][0] * 1000)}`, name: 'p', role: 'plan', source: { kind: 'dxf', fileName: 'p.dxf' },
    scale: { metresPerUnit: 1, by: 'dxf' }, flags: [],
    items: [...walls.map(([a, b], k): WallItem => ({ id: `w${k}`, kind: 'wall', a, b, bearing: 'unknown', certainty: 'read', source: 'code' })), ...extra],
  };
}
const rect = (x: number, y: number, w: number, h: number): Array<[Pt, Pt]> => [[[x, y], [x + w, y]], [[x + w, y], [x + w, y + h]], [[x + w, y + h], [x, y + h]], [[x, y + h], [x, y]]];

describe('floors placed over each other', () => {
  const ground = sheetOf([...rect(0, 0, 12, 9), [[5, 0], [5, 9]], [[0, 4], [5, 4]]]);

  it('finds the shift that lays a floor drawn elsewhere on the sheet over the one below, from their walls', () => {
    const upper = sheetOf([...rect(40.3, -7.2, 12, 9), [[48.3, -7.2], [48.3, 1.8]]]);
    const a = alignTo(ground, upper)!;
    expect(a).toMatchObject({ quarter: 0, by: 'walls', sure: true });
    expect(a.dx).toBeCloseTo(-40.3, 3);
    expect(a.dy).toBeCloseTo(7.2, 3);
  });

  it('turns a floor drawn a quarter round, and meets the stairs of both', () => {
    const turned = (p: Pt): Pt => [-p[1] + 100, p[0]];
    const stair = (at: (p: Pt) => Pt) => ({ id: 'st', kind: 'stair' as const, outline: [[1, 5], [4, 5], [4, 8.5], [1, 8.5]].map((p) => at(p as Pt)), certainty: 'read' as const, source: 'code' as const });
    const ref = sheetOf(ground.items.flatMap((i) => (i.kind === 'wall' ? [[i.a, i.b] as [Pt, Pt]] : [])), [stair((p) => p)]);
    const upper = sheetOf([...rect(0, 0, 12, 9), [[9, 0], [9, 9]] as [Pt, Pt]].map(([a, b]) => [turned(a), turned(b)] as [Pt, Pt]), [stair(turned)]);
    const a = alignTo(ref, upper)!;
    expect(a.quarter).toBe(3);
    const r = { version: 1, stage: 'review', sheets: [ref, { ...upper, align: a }], levels: initialLevels([ref, upper]) } as PlanReading;
    const f = readingFrames(r);
    const [x0, y0] = f.get(ref.id)!([4, 8.5]), [x1, y1] = f.get(upper.id)!(turned([4, 8.5]));
    expect(x1).toBeCloseTo(x0, 3);
    expect(y1).toBeCloseTo(y0, 3);
  });

  it('takes the shift the grid lines named alike give over the walls', () => {
    const grid = (label: string, a: Pt, b: Pt) => ({ id: `g${label}`, kind: 'grid' as const, label, a, b, certainty: 'read' as const, source: 'code' as const });
    const ref = sheetOf(rect(0, 0, 12, 9), [grid('A', [0, -1], [0, 10]), grid('1', [-1, 0], [13, 0])]);
    const upper = sheetOf(rect(20, 20, 6, 4), [grid('A', [17, 19], [17, 30]), grid('1', [16, 22], [30, 22])]);
    expect(alignTo(ref, upper)).toMatchObject({ dx: -17, dy: -22, by: 'grid', sure: true });
  });

  it('marks a floor whose walls barely meet the one below as one to check, and keeps a placement the engineer made', () => {
    const odd = sheetOf([...rect(100, 100, 3, 30)]);
    const r0 = { version: 1, stage: 'review', sheets: [ground, odd], levels: initialLevels([ground, odd]) } as PlanReading;
    const r1 = alignReading(r0);
    expect(r1.sheets[1]!.align?.sure).toBe(false);
    expect(alignmentUnchecked(r1).map((s) => s.id)).toEqual([odd.id]);
    const mine = { ...r1, sheets: [r1.sheets[0]!, { ...r1.sheets[1]!, align: { dx: 1, dy: 2, quarter: 0 as const, by: 'user' as const, score: 0, sure: true } }] };
    expect(alignReading(mine).sheets[1]!.align).toMatchObject({ dx: 1, dy: 2, by: 'user' });
    expect(alignmentUnchecked(mine)).toEqual([]);
  });

  it('writes the storeys of the request in one frame, so the floors stack where the engineer placed them', () => {
    const upper = sheetOf([...rect(40, 10, 12, 9), [[48, 10], [48, 19]]]);
    const r = alignReading({ version: 1, stage: 'review', sheets: [ground, upper], levels: initialLevels([ground, upper]) } as PlanReading);
    const p = structurePrompt(r);
    expect(p).toContain('aligned over each other');
    expect(p).toContain('    8.00,0.00,8.00,9.00');
    expect(p).toContain('    5.00,0.00,5.00,9.00');
  });
});
