import { describe, it, expect } from 'vitest';
import { aiOverDxf, readDxf } from '../sources';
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
});
