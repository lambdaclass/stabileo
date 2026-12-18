import { describe, it, expect } from 'vitest';
import { typicalEnd, typicalValue, withTypicalAngle, withTypicalEnds, type TypicalConnection } from '../typical-ends';
import { migrateDesignData } from '../../../model/design-data';
import type { AngleCompressionInput } from '../angle-section';

const welded: TypicalConnection = { kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' };
const bolted: TypicalConnection = { kind: 'bolted', connected: 'auto', diameterMm: 16, holeKind: 'standard', boltsPerLine: 2, lines: 1, pitchMm: 50 };

function model(typical?: Record<string, TypicalConnection>) {
  return {
    nodes: new Map([[1, { x: 0, y: 0, z: 0 }], [2, { x: 0, y: 0, z: 4 }], [3, { x: 4, y: 0, z: 4 }]]),
    elements: new Map([
      [1, { type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1 }],
      [2, { type: 'truss', nodeI: 1, nodeJ: 3, sectionId: 2 }],
    ]),
    sections: new Map([[1, { shape: 'I', h: 0.3, b: 0.15 }], [2, { shape: 'L', h: 0.075, b: 0.05 }]]),
    ...(typical ? { designData: { steelSheets: { connections: typical } } } : {}),
  };
}

describe('the typical joints of a project', () => {
  it('grips what the section offers a gusset: the longer leg of an angle, the flanges of an I, a tee by its flange', () => {
    expect(typicalEnd(bolted, { shape: 'L', h: 0.075, b: 0.05 })).toMatchObject({ kind: 'bolted', connected: 'legH', diameterMm: 16, boltsPerLine: 2, lines: 1, pitchMm: 50 });
    expect(typicalEnd(bolted, { shape: 'L', h: 0.05, b: 0.075 })).toMatchObject({ connected: 'legB' });
    expect(typicalEnd(bolted, { shape: 'I' })).toMatchObject({ connected: 'flanges' });
    expect(typicalEnd(bolted, { shape: 'T' })).toMatchObject({ connected: 'flange' });
    expect(typicalEnd(bolted, { shape: 'rect' })).toMatchObject({ connected: 'all' });
    expect(typicalEnd(welded, { shape: 'L' })).toEqual({ kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' });
    expect(typicalEnd(bolted, { h: 0.075, b: 0.16, composition: { arrangement: 'doubleBack' } })).toMatchObject({ connected: 'legH' });
  });

  it('describes only the ends a member leaves undescribed, by its role, and nothing when the role has none declared', () => {
    const ends = [{ elementId: 2, end: 'i' as const }, { elementId: 2, end: 'j' as const, connection: { kind: 'welded' as const, connected: 'legH' as const, weld: 'transverse' as const } }];
    const filled = withTypicalEnds(2, ends, model({ brace: bolted }));
    expect(filled[0]!.connection).toMatchObject({ kind: 'bolted', connected: 'legH' });
    expect(filled[1]!.connection).toEqual(ends[1]!.connection);
    expect(withTypicalEnds(2, ends, model({ column: welded }))[0]!.connection).toBeUndefined();
    expect(withTypicalEnds(1, [{ elementId: 1, end: 'i' }], model({ column: welded }))[0]!.connection).toEqual({ kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' });
    expect(withTypicalEnds(1, [{ elementId: 1, end: 'i' }], model())[0]!.connection).toBeUndefined();
  });

  it('loads an angle as the project says unless it says otherwise itself, the connectors spaced evenly over its length', () => {
    const m = { designData: { steelSheets: { angles: { endCondition: 'e5aLong', connectors: 2, connector: 'welded' as const } } } };
    const bare: { id: number; angleCompression?: AngleCompressionInput } = { id: 1 };
    expect(withTypicalAngle(bare, m, 3).angleCompression).toEqual({ endCondition: 'e5aLong', connectorSpacing: 1, connector: 'welded' });
    expect(withTypicalAngle({ angleCompression: { endCondition: 'concentric' } }, m, 3).angleCompression).toMatchObject({ endCondition: 'concentric', connectorSpacing: 1 });
    expect(withTypicalAngle(bare, {}, 3)).toEqual({ id: 1 });
    const sections = new Map([[1, { shape: 'I' }], [2, { shape: 'L' }]]);
    const member = (sectionId: number): { sectionId: number; angleCompression?: AngleCompressionInput } => ({ sectionId });
    expect(withTypicalAngle(member(1), { ...m, sections }, 3).angleCompression).toBeUndefined();
    expect(withTypicalAngle(member(2), { ...m, sections }, 3).angleCompression).toMatchObject({ endCondition: 'e5aLong' });
  });

  it('keeps a stored declaration and drops what no clause could read', () => {
    const d = migrateDesignData({
      version: 1,
      steelSheets: {
        connections: { brace: { kind: 'bolted', connected: 'auto', diameterMm: 16, holeKind: 'standard', boltsPerLine: 2, lines: 1, pitchMm: 50 }, beam: { kind: 'bolted', holeKind: 'slotted', diameterMm: 16 }, column: { kind: 'welded', connected: 'all', weld: 'longitudinal', lengthMm: -3 } },
        angles: { endCondition: 'e5zz', connectors: 2 },
        cut: { round: 500 },
        criteria: { builtUp: false, gapMm: 8 },
      },
    });
    expect(d.steelSheets?.connections).toEqual({ brace: { kind: 'bolted', connected: 'auto', diameterMm: 16, holeKind: 'standard', boltsPerLine: 2, lines: 1, pitchMm: 50 }, column: { kind: 'welded', connected: 'all', weld: 'longitudinal' } });
    expect(d.steelSheets?.angles).toEqual({ connectors: 2 });
    expect(d.steelSheets?.cut).toEqual({ round: 500 });
    expect(d.steelSheets?.criteria).toEqual({ builtUp: false, gapMm: 8 });
  });

  it('takes a typed number only within the bounds a stored project keeps, counts as whole numbers', () => {
    expect(typicalValue('diameterMm', 16)).toBe(16);
    expect(typicalValue('diameterMm', 80)).toBeUndefined();
    expect(typicalValue('boltsPerLine', 2.5)).toBeUndefined();
    expect(typicalValue('boltsPerLine', 21)).toBeUndefined();
    expect(typicalValue('lines', 0)).toBeUndefined();
    expect(typicalValue('pitchMm', Number.NaN)).toBeUndefined();
    expect(typicalValue('lengthMm', 5000)).toBe(5000);
    const stored = migrateDesignData({ version: 1, steelSheets: { connections: { brace: { kind: 'bolted', connected: 'auto', holeKind: 'standard', diameterMm: 16, boltsPerLine: 3, pitchMm: 600 } } } });
    expect(stored.steelSheets?.connections?.brace).toEqual({ kind: 'bolted', connected: 'auto', holeKind: 'standard', diameterMm: 16, boltsPerLine: 3 });
  });
});

describe('a typical bolted joint on a round bar', () => {
  it('reads as a threaded end, as a rod is nutted against the bolted plate; a tube keeps the bolts, and a welded joint stays welded', () => {
    const d = 0.016, rod = { shape: 'CHS', h: d, a: Math.PI * d * d / 4 };
    expect(typicalEnd(bolted, rod)).toEqual({ kind: 'threaded' });
    expect(typicalEnd(bolted, { shape: 'CHS', h: 0.1, t: 0.004, a: Math.PI * (0.1 * 0.1 - 0.092 * 0.092) / 4 })).toMatchObject({ kind: 'bolted' });
    expect(typicalEnd({ kind: 'welded', connected: 'auto', weld: { sizeMm: 5 } } as unknown as TypicalConnection, rod)).toMatchObject({ kind: 'welded' });
  });
});
