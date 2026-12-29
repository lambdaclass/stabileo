import { describe, expect, it } from 'vitest';
import { applyVisionReading, sheetFromRaster } from '../sources';
import { initialLevels } from '../levels';
import { blockers, calibrate, confirm, reopen, setLevels, setSheet } from '../ops';
import { sheetFrame, structurePrompt, templateSegments } from '../to-structure';
import { readingTemplates } from '../templates';
import type { PlanReading } from '../types';

const RAW = {
  sheet_role: 'plan', sheet_name: 'Planta tipo', level: { name: 'Tipo', repeats: 4, height_m: 3 },
  walls: [
    { a: [100, 100], b: [700, 100], exterior: true }, { a: [700, 100], b: [700, 500], exterior: true },
    { a: [700, 500], b: [100, 500], exterior: true }, { a: [100, 500], b: [100, 100], exterior: true },
    { a: [340, 100], b: [340, 500] },
  ],
  openings: [{ kind: 'door', a: [340, 260], b: [340, 330] }],
  rooms: [{ at: [200, 300], name: 'Dormitorio', use: 'bedroom' }, { at: [500, 300], name: 'Estar', use: 'living' }],
  dimensions: [{ a: [100, 60], b: [700, 60], value_m: 12 }],
  regions: [{ kind: 'elevator', outline: [[620, 420], [690, 420], [690, 490], [620, 490]] }],
  uncertainties: [],
};

function reading(): PlanReading {
  const sheet = applyVisionReading(sheetFromRaster('data:image/jpeg;base64,AA', 1000, 1000, 'tipo.jpg', 'image'), RAW);
  return { version: 1, stage: 'review', sheets: [sheet], levels: initialLevels([sheet]), brief: 'Viviendas' };
}

describe('a confirmed reading as the request for the structure', () => {
  it('puts every plan in metres, y up, its lower left corner at the origin', () => {
    const r = reading();
    const at = sheetFrame(r.sheets[0]!)!;
    expect(at([100, 500])).toEqual([0, 0]);
    const [x, y] = at([700, 100]);
    expect(x).toBeCloseTo(12, 6);
    expect(y).toBeCloseTo(8, 6);
  });

  it('says the storeys with the typical floor written once, the rooms, the shaft and the doors, and asks for create_building_on_plan', () => {
    const p = structurePrompt(reading());
    expect(p).toContain('Tipo 1: 0.00, 3.00, plan A (typical floor: write it once)');
    expect(p).toContain('Tipo 4: 9.00, 3.00');
    expect(p).toContain('Roof at 12.00.');
    expect(p).toMatch(/Dormitorio, bedroom, 3\d\.\d\d, /);
    expect(p).toContain('Elevator shaft');
    expect(p).toContain('Doors (no column in them)');
    expect(p).toContain('12.00,0.00,0.00,0.00 ext');
    expect(p).toContain('Tipo 2: 3.00, 3.00, plan A (same as Tipo 1)');
    expect(p).toContain('What they said about the building: Viviendas');
    expect(p).toContain('create_building_on_plan');
    expect(p).not.toMatch(/data:image|base64/);
  });

  it('stays short: a plan of a few rooms is well under two thousand characters', () => {
    expect(structurePrompt(reading()).length).toBeLessThan(2000);
  });

  it('lays one template per level, in metres, and none for a level without a plan', () => {
    const r = reading();
    const extra = setLevels(r, [...r.levels, { id: 'lx', name: 'Azotea', elevationM: 12, heightM: 3, sheetId: null, repeats: 1 }]);
    const t = readingTemplates(extra, 'x');
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ z: 0, unit: 'm', source: 'plan-reading' });
    expect(Math.max(...templateSegments(r.sheets[0]!))).toBeCloseTo(12, 6);
  });
});

describe('what keeps a reading from being confirmed', () => {
  it('a plan without a scale, until it is calibrated', () => {
    const r0 = reading();
    const noScale: PlanReading = { ...r0, sheets: [{ ...r0.sheets[0]!, scale: { metresPerUnit: null, by: null } }] };
    expect(blockers(noScale).map((b) => b.key)).toEqual(['planRead.block.noScale']);
    const cal = calibrate(noScale, noScale.sheets[0]!.id, [100, 100], [700, 100], 12);
    expect(cal.sheets[0]!.scale).toMatchObject({ by: 'twoPoints', distanceM: 12 });
    expect(cal.sheets[0]!.scale.metresPerUnit).toBeCloseTo(0.02, 9);
    expect(cal.sheets[0]!.scale.spread).toBeCloseTo(0, 6);
    expect(blockers(cal)).toEqual([]);
  });

  it('no levels, or a level whose plan is gone', () => {
    const r = reading();
    expect(blockers(setLevels(r, [])).map((b) => b.key)).toEqual(['planRead.block.noLevels']);
    expect(blockers(setLevels(r, [{ ...r.levels[0]!, sheetId: 'gone' }])).map((b) => b.key)).toEqual(['planRead.block.levelWithoutSheet']);
  });

  it('a level read from a structural drawing counts it as a plan, scale included', () => {
    const r = reading();
    const structure: PlanReading = { ...r, sheets: [{ ...r.sheets[0]!, role: 'structure', scale: { metresPerUnit: null, by: null } }] };
    expect(blockers(structure).map((b) => b.key)).toEqual(['planRead.block.noScale']);
    expect(structurePrompt(calibrate(structure, r.sheets[0]!.id, [100, 100], [700, 100], 12))).toContain('Plan A "Planta tipo"');
  });

  it('a sheet marked as a section or a site plan takes its levels with it; a structural drawing keeps them', () => {
    const r = reading();
    const id = r.sheets[0]!.id;
    expect(setSheet(r, id, { role: 'section' }).levels).toEqual([]);
    expect(setSheet(r, id, { role: 'structure' }).levels).toHaveLength(1);
    expect(setSheet(r, id, { name: 'PB' }).levels).toHaveLength(1);
  });

  it('confirm and reopen', () => {
    const c = confirm(reading(), '2026-12-14T10:00:00.000Z');
    expect(c).toMatchObject({ stage: 'confirmed', confirmedAt: '2026-12-14T10:00:00.000Z' });
    const o = reopen(c);
    expect(o.stage).toBe('review');
    expect('confirmedAt' in o).toBe(false);
  });
});
