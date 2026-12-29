import { describe, expect, it } from 'vitest';
import { applyVisionReading, roomMetrics, sheetFromDxf, sheetFromRaster } from '../sources';
import { initialLevels } from '../levels';
import type { RegionItem } from '../types';

const RAW = {
  sheet_role: 'plan', sheet_name: 'Planta baja', level: { name: 'PB', height_m: 2.8 },
  walls: [
    { a: [100, 100], b: [700, 100] }, { a: [700, 100], b: [700, 500] }, { a: [700, 500], b: [100, 500] }, { a: [100, 500], b: [100, 100] },
    { a: [340, 100], b: [340, 260] }, { a: [340, 330], b: [340, 500] },
  ],
  openings: [{ kind: 'door', a: [340, 260], b: [340, 330] }],
  rooms: [{ at: [200, 300], name: 'Dormitorio', use: 'bedroom', certainty: 'read' }, { at: [500, 300], name: 'Estar', use: 'living', certainty: 'read' }],
  dimensions: [{ a: [100, 60], b: [700, 60], value_m: 10 }, { a: [60, 100], b: [60, 500], value_m: 6.667 }],
  regions: [{ kind: 'stair', outline: [[600, 400], [690, 400], [690, 490], [600, 490]] }],
  uncertainties: ['La cota de la izquierda está borrosa.'],
};

describe('a raster sheet read by the AI', () => {
  it('becomes rooms found from the walls, named by their labels, at the scale of its dimensions', () => {
    const sheet = applyVisionReading(sheetFromRaster('data:image/jpeg;base64,AA', 1000, 1000, 'pb.jpg', 'image'), RAW);
    expect(sheet.name).toBe('Planta baja');
    expect(sheet.scale.metresPerUnit).toBeCloseTo(10 / 600, 6);
    const rooms = sheet.items.filter((i): i is RegionItem => i.kind === 'room');
    expect(rooms.map((r) => r.name).sort()).toEqual(['Dormitorio', 'Estar']);
    const bed = rooms.find((r) => r.name === 'Dormitorio')!;
    expect(roomMetrics(sheet, bed)!.areaM2).toBeCloseTo(4 * 6.667, 1);
    expect(sheet.items.some((i) => i.kind === 'stair')).toBe(true);
    expect(sheet.flags.map((f) => f.text)).toContain('La cota de la izquierda está borrosa.');
    expect(sheet.levelHint).toEqual({ name: 'PB', heightM: 2.8 });
    expect(initialLevels([sheet])[0]).toMatchObject({ name: 'PB', elevationM: 0, heightM: 2.8, repeats: 1 });
  });

  it('keeps a room\'s label as written on the drawing when the AI calls the room something else, and flags the disagreement', () => {
    const raw = { ...RAW, rooms: [{ at: [200, 300], name: 'Dormitorio', use: 'living', certainty: 'read' }, { at: [500, 300], name: 'Estar', use: 'living', certainty: 'read' }] };
    const sheet = applyVisionReading(sheetFromRaster('x', 1000, 1000, 'pb.jpg', 'image'), raw);
    const bed = sheet.items.filter((i): i is RegionItem => i.kind === 'room').find((r) => r.name === 'Dormitorio')!;
    expect(bed.use).toBe('bedroom');
    expect(bed.certainty).toBe('uncertain');
    expect(sheet.flags.some((f) => /^planRead\.flag\.label(Outscored|Conflict)\|use:bedroom/.test(f.text) && f.itemIds.includes(bed.id))).toBe(true);
  });

  it('without a legible dimension has no scale, and says so', () => {
    const sheet = applyVisionReading(sheetFromRaster('x', 800, 600, 'c.png', 'image'), { ...RAW, dimensions: [] });
    expect(sheet.scale.metresPerUnit).toBeNull();
    expect(sheet.flags.some((f) => f.text.startsWith('planRead.flag.noScale'))).toBe(true);
    expect(roomMetrics(sheet, sheet.items.find((i): i is RegionItem => i.kind === 'room')!)).toBeNull();
  });

  it('flags dimensions that disagree, and drops points off the image', () => {
    const sheet = applyVisionReading(sheetFromRaster('x', 1000, 1000, 'c.png', 'image'), { ...RAW, dimensions: [{ a: [100, 60], b: [700, 60], value_m: 10 }, { a: [60, 100], b: [60, 500], value_m: 9 }], walls: [...RAW.walls, { a: ['x', 1], b: [2, 2] }] });
    expect(sheet.flags.some((f) => f.text.startsWith('planRead.flag.scaleSpread'))).toBe(true);
  });
});

const dxf = (entities: string) => `0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n6\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${entities}0\nENDSEC\n0\nEOF\n`;
const line = (layer: string, x1: number, y1: number, x2: number, y2: number) => `0\nLINE\n8\n${layer}\n10\n${x1}\n20\n${y1}\n30\n0\n11\n${x2}\n21\n${y2}\n31\n0\n`;
const text = (layer: string, x: number, y: number, s: string) => `0\nTEXT\n8\n${layer}\n10\n${x}\n20\n${y}\n30\n0\n40\n0.2\n1\n${s}\n`;

describe('a DXF read by code alone', () => {
  it('gives walls, rooms and their labels in metres, with no AI call', () => {
    const walls = [[0, 0, 8, 0], [8, 0, 8, 5], [8, 5, 0, 5], [0, 5, 0, 0], [3, 0, 3, 5]];
    const body = walls.map(([a, b, c, d]) => line('MUROS', a!, b!, c!, d!)).join('') + text('TEXTOS', 1.5, 2.5, 'DORMITORIO') + text('TEXTOS', 5.5, 2.5, 'COCINA');
    const sheet = sheetFromDxf(dxf(body), 'casa.dxf');
    if ('refused' in sheet) throw new Error(sheet.refused);
    expect(sheet.scale).toMatchObject({ metresPerUnit: 1, by: 'dxf' });
    expect(sheet.source.lines!.length).toBeGreaterThan(0);
    const rooms = sheet.items.filter((i): i is RegionItem => i.kind === 'room');
    expect(rooms).toHaveLength(2);
    expect(rooms.map((r) => r.use).sort()).toEqual(['bedroom', 'kitchen']);
  });

  it('a drawing in millimetres far from the origin keeps its line work and its rooms, in metres', () => {
    const X = 5_400_000, Y = 6_200_000;
    const mm = (entities: string) => dxf(entities).replace('$INSUNITS\n70\n6', '$INSUNITS\n70\n4');
    const walls = [[0, 0, 8000, 0], [8000, 0, 8000, 5000], [8000, 5000, 0, 5000], [0, 5000, 0, 0], [3000, 0, 3000, 5000]];
    const body = walls.map(([a, b, c, d]) => line('MUROS', X + a!, Y + b!, X + c!, Y + d!)).join('');
    const sheet = sheetFromDxf(mm(body), 'mm.dxf');
    if ('refused' in sheet) throw new Error(sheet.refused);
    expect(sheet.source.lines!.length).toBe(walls.length * 4);
    expect(sheet.source.lines![0]).toBeCloseTo(X / 1000, 6);
    const rooms = sheet.items.filter((i): i is RegionItem => i.kind === 'room');
    expect(rooms).toHaveLength(2);
    expect(rooms.map((r) => Math.round(roomMetrics(sheet, r)!.areaM2)).sort((a, b) => a - b)).toEqual([15, 25]);
  });

  it('refuses what is not a drawing', () => {
    expect(sheetFromDxf('not a dxf', 'x.dxf')).toEqual({ refused: expect.any(String) });
  });
});
