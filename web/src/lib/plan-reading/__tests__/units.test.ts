import { describe, expect, it } from 'vitest';
import { inUnit, unitFromDoors, UNIT_M } from '../units';
import { readDxf, applyVisionReading, sheetFromRaster } from '../sources';
import { setUnit } from '../ops';
import { initialLevels } from '../levels';
import { structurePrompt } from '../to-structure';
import { buildDxf, dxfArc, dxfLine } from '../../cad/__tests__/dxf-fixture';
import type { PlanReading, PlanSheet, RegionItem } from '../types';

describe('the unit a drawing is in, from its doors', () => {
  it.each([
    [[0.8, 0.9, 0.85, 0.7], 'm'], [[80, 90, 85], 'cm'], [[800, 900, 850, 750], 'mm'], [[2.7, 3, 2.5], 'ft'], [[32, 36, 30], 'in'],
  ])('door swings of %j are drawn in %s', (radii, unit) => {
    expect(unitFromDoors(radii)).toBe(unit);
  });

  it('says nothing from too few doors or from swings no door has', () => {
    expect(unitFromDoors([0.9, 0.9])).toBeNull();
    expect(unitFromDoors([5, 6, 7])).toBeNull();
    expect(unitFromDoors([])).toBeNull();
  });
});

const box = (x0: number, y0: number, x1: number, y1: number) => [dxfLine('MUROS', x0, y0, x1, y0), dxfLine('MUROS', x1, y0, x1, y1), dxfLine('MUROS', x1, y1, x0, y1), dxfLine('MUROS', x0, y1, x0, y0)];

function feetHouse(): PlanSheet {
  const t = 0.5;
  const walls = [...box(0, 0, 40, 30), ...box(t, t, 40 - t, 30 - t)];
  const doors = [5, 15, 25, 35].map((x) => dxfArc('PUERTAS', x, t, 3, 0, 90));
  const r = readDxf(buildDxf({ insunits: 6, layers: ['MUROS', 'PUERTAS'], entities: [...walls, ...doors].join('\n') }), 'feet.dxf');
  if ('refused' in r) throw new Error('refused');
  return r.parts[0]!.sheet;
}

describe('a drawing read in another unit', () => {
  it('reads a house drawn in feet as metres at first, suggests feet from its doors, and is read again in feet on request', () => {
    const sheet = feetHouse();
    expect(sheet.scale).toMatchObject({ unit: 'm', suggestedUnit: 'ft' });
    expect(sheet.flags.map((f) => f.text)).toContain('planRead.flag.unitSuggest');
    const r: PlanReading = { version: 1, stage: 'review', sheets: [sheet], levels: initialLevels([sheet]) };
    const ft = setUnit(r, sheet.id, 'ft').sheets[0]!;
    expect(ft.scale.unit).toBe('ft');
    expect(ft.scale.suggestedUnit).toBeUndefined();
    expect(ft.flags.find((f) => f.text === 'planRead.flag.unitSuggest')?.resolved).toBe(true);
    const xs = ft.items.flatMap((i) => (i.kind === 'wall' ? [i.a[0], i.b[0]] : []));
    expect(Math.max(...xs)).toBeCloseTo(39.75 * UNIT_M.ft, 3);
    expect(Math.max(...ft.source.lines!.filter((_, i) => i % 2 === 0))).toBeCloseTo(40 * UNIT_M.ft, 3);
  });

  it('keeps every measure of a sheet in proportion when its unit changes, and back', () => {
    const sheet = feetHouse();
    const back = inUnit(inUnit(sheet, 'cm'), 'm');
    const pts = (s: PlanSheet) => s.items.flatMap((i) => ('outline' in i ? i.outline.flat() : i.kind === 'column' ? [...i.at] : [...i.a, ...i.b]));
    pts(back).forEach((v, k) => expect(v).toBeCloseTo(pts(sheet)[k]!, 9));
    expect(inUnit(sheet, 'm')).toBe(sheet);
  });
});

describe('a floor step', () => {
  it('is read from the AI with its drop and asked of the structure', () => {
    const raw = {
      sheet_role: 'plan', walls: [{ a: [100, 100], b: [900, 100] }, { a: [900, 100], b: [900, 900] }, { a: [900, 900], b: [100, 900] }, { a: [100, 900], b: [100, 100] }],
      rooms: [], openings: [], uncertainties: [],
      dimensions: [{ a: [100, 60], b: [900, 60], value_m: 16 }],
      regions: [{ kind: 'step', outline: [[500, 500], [900, 500], [900, 900], [500, 900]], drop_m: 0.45 }, { kind: 'step', outline: [[100, 500], [300, 500], [300, 700], [100, 700]] }],
    };
    const sheet = applyVisionReading(sheetFromRaster('data:image/jpeg;base64,AA', 1000, 1000, 'p.jpg', 'image'), raw);
    const steps = sheet.items.filter((i): i is RegionItem => i.kind === 'step');
    expect(steps.map((s) => s.dropM)).toEqual([0.45, undefined]);
    const p = structurePrompt({ version: 1, stage: 'review', sheets: [sheet], levels: initialLevels([sheet]) });
    expect(p).toContain('the slab there is 0.45 m below the floor around it');
    expect(p).toContain('at another level than the floor around it (height not given: ask)');
  });
});
