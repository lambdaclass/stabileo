import { describe, expect, it } from 'vitest';
import { rcColumn, roofProfiles, trussDepth } from '../predimension';

/** Fixed cases that pin each coefficient: a change of any of them changes one of these profiles. */
describe('predimensioning on fixed cases', () => {
  const light = { spanM: 24, bayM: 6, heightM: 7, deadKnM2: 0.4, liveKnM2: 0.3 };
  const heavy = { spanM: 32, bayM: 9, heightM: 7, deadKnM2: 1.5, liveKnM2: 1.0 };

  it('a light 24 m roof', () => {
    expect(roofProfiles(light, { truss: 'flat' })).toEqual({ value: { chord: 'CF SHS 70x70x4', diagonal: 'CF SHS 40x40x2.5', post: 'CF SHS 40x40x2.5', purlin: 'UPN 100' }, rules: ['steel.truss.chord.area', 'steel.purlin.span'], outside: [] });
    expect(roofProfiles(light, { truss: 'pitched' }).value).toEqual({ chord: 'CF SHS 70x70x3', diagonal: 'CF SHS 40x40x2', post: 'CF SHS 40x40x2', purlin: 'UPN 100' });
    expect(roofProfiles(light, { truss: 'rolled' })).toEqual({ value: { rafter: 'IPE 450', column: 'IPE 550', purlin: 'UPN 100' }, rules: ['steel.portal.rafter.depth', 'steel.portal.column.inertia', 'steel.purlin.span'], outside: [] });
    expect(roofProfiles(light, { truss: 'flat', depthM: 3 }).value.chord).toBe('CF SHS 60x60x3');
  });

  it('a heavy 32 m roof at 9 m', () => {
    expect(roofProfiles(heavy, { truss: 'flat' }).value).toEqual({ chord: 'CF SHS 180x180x10', diagonal: 'CF SHS 150x150x4', post: 'CF SHS 150x150x4', purlin: 'UPN 220' });
    expect(roofProfiles(heavy, { truss: 'rolled' }).value).toEqual({ rafter: 'IPE 600', column: 'IPE 750 x 134', purlin: 'UPN 220' });
  });

  it('a truss under a transport limit, and one past its range', () => {
    expect(trussDepth(36, 2.5)).toEqual({ value: { depthM: 2.5, panels: 14 }, rules: ['steel.truss.flat.depth', 'steel.truss.panel', 'steel.truss.transport.depth'], outside: [] });
    expect(trussDepth(36, 4)).toEqual({ value: { depthM: 3, panels: 12 }, rules: ['steel.truss.flat.depth', 'steel.truss.panel'], outside: [] });
    expect(trussDepth(70)).toEqual({ value: { depthM: 5.85, panels: 12 }, rules: [], outside: ['steel.truss.flat.depth', 'steel.truss.panel'] });
  });

  it('a column by its place in the plan and its clear height', () => {
    expect(rcColumn(25, 5, { clearHeightM: 3, position: 'edge' }).value).toBe(0.35);
    expect(rcColumn(25, 5, { clearHeightM: 4.5, position: 'corner' }).value).toBe(0.6);
    expect(rcColumn(25, 5, { clearHeightM: 4.5 }).value).toBe(0.45);
    expect(rcColumn(25, 5, { clearHeightM: 4.5, corner: true }).value).toBe(0.6);
  });
});
