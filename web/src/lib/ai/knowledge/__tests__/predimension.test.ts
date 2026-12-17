import { describe, expect, it } from 'vitest';
import { RULES, applies } from '../rules';
import { frameSpacing, lightestProfile, rcBeam, rcColumn, rcSlab, roofProfiles, trussDepth } from '../predimension';

describe('predimensioning rules', () => {
  it('every rule names its data, its sources and its range, and is experimental', () => {
    for (const r of Object.values(RULES)) {
      expect(r.data.length, r.id).toBeGreaterThan(0);
      expect(r.sources.length, r.id).toBeGreaterThan(0);
      expect(Object.keys(r.range).length, r.id).toBeGreaterThan(0);
      expect(r.status).toBe('experimental');
      expect(r.data.every((d) => /^D[AH]-\d{3}$|^HD-\d{3}$|^R[AHC]-\d{3}$|^atlas-v1:/.test(d)), r.id).toBe(true);
    }
    expect(new Set(Object.values(RULES).map((r) => r.id)).size).toBe(Object.keys(RULES).length);
    expect(applies(RULES.rcBeamDepth, { spanM: 6 })).toBe(true);
    expect(applies(RULES.rcBeamDepth, { spanM: 14 })).toBe(false);
  });

  it('a flat truss is span/15 deep, the one depth inside every book\'s range, with panels about as long as it is deep', () => {
    const t = trussDepth(24);
    expect(t.value).toEqual({ depthM: 1.6, panels: 16 });
    expect(t.rules).toEqual(['steel.truss.flat.depth', 'steel.truss.panel']);
    expect(trussDepth(80).outside).toContain('steel.truss.flat.depth');
  });

  it('frames are spaced about span/4, between 5 and 8 m', () => {
    expect(frameSpacing(20).value).toBe(5);
    expect(frameSpacing(28).value).toBe(7);
    expect(frameSpacing(48).value).toBe(8);
  });

  it('chords grow with the span and the load, and a portal rafter is about span/55 deep', () => {
    const light = roofProfiles({ spanM: 12, bayM: 6, heightM: 6, deadKnM2: 0.35, liveKnM2: 0.5 }, { truss: 'flat' });
    const heavy = roofProfiles({ spanM: 30, bayM: 6, heightM: 6, deadKnM2: 0.35, liveKnM2: 2 }, { truss: 'flat' });
    const area = (name: string) => lightestProfile('CFSHS', (p) => p.name === name).a;
    expect(area(heavy.value.chord!)).toBeGreaterThan(area(light.value.chord!));
    expect(light.rules).toContain('steel.truss.chord.area');
    const portal = roofProfiles({ spanM: 22, bayM: 6, heightM: 6, deadKnM2: 0.25, liveKnM2: 0.96 }, { truss: 'rolled' });
    const rafter = lightestProfile('IPE', (p) => p.name === portal.value.rafter);
    expect(rafter.h).toBeGreaterThanOrEqual(400);
    expect(portal.rules).toEqual(expect.arrayContaining(['steel.portal.rafter.depth', 'steel.portal.column.inertia']));
  });

  it('a reinforced-concrete beam is span/12 to span/10 deep in 5 cm steps, its width a third of that', () => {
    expect(rcBeam({ spanM: 6, continuous: true }).value).toEqual({ b: 0.2, h: 0.5 });
    expect(rcBeam({ spanM: 6, continuous: false }).value).toEqual({ b: 0.2, h: 0.6 });
    expect(rcBeam({ spanM: 3, continuous: true }).value.h).toBe(0.3);
  });

  it('a slab two-way takes the code\'s formula with stiff beams, at least 12 cm, and span/28 one-way; a column carries 10 kN/m² per floor', () => {
    expect(rcSlab(5, 6).value).toBe(0.15);
    expect(rcSlab(4, 4).value).toBe(0.12);
    expect(rcSlab(3.5, 9).value).toBe(0.13);
    expect(rcColumn(25, 4).value).toBe(0.3);
    expect(rcColumn(25, 4, { corner: true }).value).toBeGreaterThanOrEqual(0.3);
    expect(rcColumn(9, 1).value).toBe(0.2);
    const tall = rcColumn(9, 1, { clearHeightM: 2.6, position: 'corner' });
    expect(tall.value).toBe(0.35);
    expect(tall.rules).toContain('rc.column.simplified');
    expect(rcColumn(9, 1, { clearHeightM: 2.4 }).value).toBe(0.25);
    expect(rcColumn(9, 1, { clearHeightM: 2.4, seismic: true }).value).toBe(0.3);
  });
});

describe('a building on a grid, sized from its geometry', () => {
  it('takes the beam from the longest span, the slab from the largest panel and the column from the largest tributary area', async () => {
    const { predimensionBuilding } = await import('../building-sizes');
    const s = predimensionBuilding({ axesX: [0, 6, 12, 18], axesY: [0, 5, 10], levels: [{ z: 0 }, { z: 3 }, { z: 6 }, { z: 9 }, { z: 12 }] as never });
    expect(s.beam).toEqual({ b: 0.2, h: 0.5 });
    expect(s.slabThickness).toBe(0.15);
    expect(s.column.b).toBe(s.column.h);
    expect(s.column.b).toBe(0.35);
    expect(s.rules).toEqual(expect.arrayContaining(['rc.beam.depth', 'rc.slab.thickness', 'rc.column.area']));
  });
});

describe('findings of the extended sweep, as experimental rules', () => {
  it('caps a flat truss at the transportable depth', () => {
    const t = trussDepth(48, 3);
    expect(t.value.depthM).toBe(3);
    expect(t.rules).toContain('steel.truss.transport.depth');
  });
});
