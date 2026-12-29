import { describe, expect, it } from 'vitest';
import { applyVisionReading, sheetFromRaster } from '../sources';
import { initialLevels } from '../levels';
import { applyPlanEdit, readingDigest } from '../edit-tool';
import type { PlanReading, RegionItem } from '../types';

const RAW = {
  sheet_role: 'plan', sheet_name: 'PB',
  walls: [{ a: [100, 100], b: [700, 100] }, { a: [700, 100], b: [700, 500] }, { a: [700, 500], b: [100, 500] }, { a: [100, 500], b: [100, 100] }, { a: [400, 100], b: [400, 500] }],
  rooms: [{ at: [250, 300], name: 'Dormitorio', use: 'bedroom' }, { at: [550, 300], name: 'Estar', use: 'living' }],
  dimensions: [{ a: [100, 60], b: [700, 60], value_m: 12 }],
  uncertainties: [],
};
const reading = (): PlanReading => {
  const s = applyVisionReading(sheetFromRaster('x', 1000, 1000, 'pb.png', 'image'), RAW);
  return { version: 1, stage: 'review', sheets: [s], levels: initialLevels([s]) };
};
const room = (r: PlanReading, name: string) => r.sheets[0]!.items.find((i): i is RegionItem => i.kind === 'room' && i.name === name)!;

describe('the reading corrected by text', () => {
  it('is told to the AI with ids, kinds, uses, areas and where each room lies, without coordinates', () => {
    const r = reading();
    const d = readingDigest(r);
    expect(d).toContain(`${room(r, 'Estar').id} room "Estar" living 48 m² right`);
    expect(d).toContain(`${room(r, 'Dormitorio').id} room "Dormitorio" bedroom 48 m² left`);
    expect(d).toMatch(/Levels: PB at 0 m, 3 m high, sheet s/);
    expect(d).not.toMatch(/\d+,\d+/);
  });

  it('applies renames, uses, walls, deletions and levels; unknown ids and bad values change nothing', () => {
    const r = reading();
    const estar = room(r, 'Estar').id;
    const wall = r.sheets[0]!.items.find((i) => i.kind === 'wall')!.id;
    const out = applyPlanEdit(r, {
      rooms: [{ id: estar, name: 'Cocina', use: 'kitchen' }, { id: 'nope', name: 'X' }],
      walls: [{ id: wall, bearing: 'bearing', exterior: true }],
      levels: [{ name: 'PB', elevation_m: 0, height_m: 3, sheet: r.sheets[0]!.id }, { name: 'Tipo', elevation_m: 3, height_m: 2.9, repeats: 6, sheet: r.sheets[0]!.id }, { name: 'bad', elevation_m: 1, height_m: 0.5 }],
      answer: 'Listo: cocina y seis pisos tipo.',
    });
    expect(out.changed).toBe(3);
    expect(room(out.reading, 'Cocina')).toMatchObject({ use: 'kitchen', source: 'user', certainty: 'read' });
    expect(out.reading.sheets[0]!.items.find((i) => i.id === wall)).toMatchObject({ bearing: 'bearing', exterior: true });
    expect(out.reading.levels.map((l) => [l.name, l.repeats])).toEqual([['PB', 1], ['Tipo', 6]]);
    expect(out.answer).toBe('Listo: cocina y seis pisos tipo.');
    expect(applyPlanEdit(r, { delete: [room(r, 'Dormitorio').id], answer: '' }).reading.sheets[0]!.items.some((i) => i.kind === 'room' && i.name === 'Dormitorio')).toBe(false);
    expect(applyPlanEdit(r, { rooms: [{ id: 'nope' }], answer: 'No está.' }).changed).toBe(0);
  });
});
