import { describe, expect, it } from 'vitest';
import { bandUnder, bands, carve, split } from '../geometry';
import { GROUND_STUDY_KINDS, migrateGroundStudies, newLayer, newStudy } from '../study';
import { bearingFactors, groundAt, ultimatePressure } from '../theories';
import type { FootingStudy } from '../study';

describe('stored ground studies', () => {
  it('come back as they were saved', () => {
    const studies = GROUND_STUDY_KINDS.map((kind, k) => newStudy(kind, k + 1, `study ${k}`, 'soil'));
    const stored = JSON.parse(JSON.stringify({ version: 1, studies }));
    expect(migrateGroundStudies(stored)).toEqual({ version: 1, studies });
  });

  it('leave out what cannot be read and keep what can', () => {
    const good = newStudy('slope', 4, 'ok', 'soil');
    const stored = { version: 1, studies: [{ ...good, id: 'x' }, { ...newStudy('footing', 2, 'no layers', 'soil'), layers: [] }, { ...good, height: 'tall', mesh: 'huge' }, { ...good, id: 4 }, null, { kind: 'tunnel', id: 9, layers: [newLayer(1, 'a')] }] };
    const read = migrateGroundStudies(stored)!;
    expect(read.studies).toHaveLength(1);
    expect(read.studies[0]).toEqual(good);
    expect(migrateGroundStudies({ version: 1, studies: [] })).toBeUndefined();
    expect(migrateGroundStudies(null)).toBeUndefined();
    expect(migrateGroundStudies({ studies: 'many' })).toBeUndefined();
  });
});

describe('the pieces of ground', () => {
  it('are what is left of a rectangle round a cut', () => {
    const pieces = carve({ x0: -5, x1: 5, y0: -4, y1: 0 }, { x0: -1, x1: 1, y0: -2, y1: -1 });
    expect(pieces).toHaveLength(4);
    expect(pieces.reduce((sum, r) => sum + (r.x1 - r.x0) * (r.y1 - r.y0), 0)).toBeCloseTo(40 - 2, 12);
    expect(carve({ x0: 0, x1: 1, y0: 0, y1: 1 }, { x0: 2, x1: 3, y0: 0, y1: 1 })).toHaveLength(1);
    expect(carve({ x0: -5, x1: 5, y0: -4, y1: 0 }, { x0: -1, x1: 1, y0: -1, y1: 1 })).toHaveLength(3);
    expect(split({ x0: 0, x1: 6, y0: -10, y1: 0 }, [], [-2, -5, -20])).toHaveLength(3);
  });

  it('are layers stacked down to the bottom, the last one reaching it', () => {
    const layers = [{ ...newLayer(1, 'a'), thickness: 3 }, { ...newLayer(2, 'b'), thickness: 2 }, { ...newLayer(3, 'c'), thickness: 1 }];
    expect(bands(layers, 0, -20).map((b) => [b.y1, b.y0])).toEqual([[0, -3], [-3, -5], [-5, -20]]);
    expect(bands(layers, 0, -4).map((b) => b.layer.id)).toEqual([1, 2]);
  });

  it('are bands cut under a sloping surface', () => {
    const surface: Array<[number, number]> = [[0, 10], [12, 10], [32, 0], [40, 0]];
    expect(bandUnder(surface, 5, 10)).toEqual([[0, 5], [22, 5], [12, 10], [0, 10]]);
    expect(bandUnder(surface, -3, 0)).toEqual([[0, -3], [40, -3], [40, 0], [0, 0]]);
    expect(bandUnder(surface, 12, 15)).toBeNull();
  });
});

describe('the classical bearing capacity', () => {
  it('uses each author\'s factors', () => {
    const [nc, nq, ngamma] = bearingFactors('vesic', 30);
    expect(nc).toBeCloseTo(30.14, 2);
    expect(nq).toBeCloseTo(18.4, 2);
    expect(ngamma).toBeCloseTo(22.4, 1);
    expect(bearingFactors('meyerhof', 30)[2]).toBeCloseTo(15.67, 1);
    expect(bearingFactors('hansen', 30)[2]).toBeCloseTo(15.07, 1);
    const terzaghi = bearingFactors('terzaghi', 30);
    expect(terzaghi[0]).toBeCloseTo(37.16, 1);
    expect(terzaghi[1]).toBeCloseTo(22.46, 1);
    expect(bearingFactors('terzaghi', 0)[0]).toBeCloseTo(5.71, 2);
    expect(bearingFactors('hansen', 0)[0]).toBe(2 + Math.PI);
    expect(bearingFactors('hansen', 0)[1]).toBeCloseTo(1, 12);
    expect(bearingFactors('hansen', 0)[2]).toBeCloseTo(0, 12);
  });

  it('is Prandtl\'s on the surface of clay and grows with depth and with a round shape', () => {
    const ground = { cohesion: 50, friction: 0, unitWeight: 18, overburden: 0 };
    expect(ultimatePressure('vesic', ground, { width: 2, depth: 0, round: false })).toBeCloseTo((2 + Math.PI) * 50, 9);
    expect(ultimatePressure('meyerhof', ground, { width: 2, depth: 0, round: true })).toBeCloseTo(1.2 * (2 + Math.PI) * 50, 9);
    const buried = { ...ground, overburden: 18 };
    expect(ultimatePressure('hansen', buried, { width: 2, depth: 1, round: false })).toBeCloseTo((2 + Math.PI) * 50 * 1.2 + 18, 9);
  });

  it('reads the ground at the founding level through the layers and the water', () => {
    const study = { ...(newStudy('footing', 1, 'F', 'soil') as FootingStudy), depth: 3, waterDepth: 2, layers: [{ ...newLayer(1, 'fill'), thickness: 1, unitWeight: 16, saturatedUnitWeight: 19 }, { ...newLayer(2, 'sand'), unitWeight: 18, saturatedUnitWeight: 20 }] };
    const at = groundAt(study);
    expect(at.layer.id).toBe(2);
    expect(at.total).toBeCloseTo(16 + 18 + 20, 12);
    expect(at.effective).toBeCloseTo(54 - 9.81, 12);
    expect(at.submerged).toBe(true);
  });
});
