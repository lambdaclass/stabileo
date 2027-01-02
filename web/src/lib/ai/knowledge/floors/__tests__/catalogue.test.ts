import { describe, expect, it } from 'vitest';
import data from '../../data/floor-systems.json';
import { FLOOR_SYSTEMS, parseFloorSystems } from '../catalogue';

type Raw = { systems: Array<Record<string, unknown>> };
const changed = (id: string, change: Record<string, unknown>) => { const d = structuredClone(data) as unknown as Raw; Object.assign(d.systems.find((s) => s.id === id)!, change); return d; };
const caps = (id: string) => (data.systems.find((s) => s.id === id)!.capabilities);

describe('the catalogue of concrete floors', () => {
  it('has both families, each with something it builds and something it only tells of', () => {
    for (const family of ['monolithic', 'precast']) {
      const of = FLOOR_SYSTEMS.filter((s) => s.family === family);
      expect(new Set(of.map((s) => s.modality)), family).toEqual(new Set(['generates', 'conceptual']));
    }
  });

  it('takes none as verified, and each says what is left to decide and where it comes from', () => {
    for (const s of FLOOR_SYSTEMS) {
      expect(s.capabilities.verify, s.id).not.toBe('yes');
      expect(s.needs.length, s.id).toBeGreaterThan(0);
      expect(s.sources.length, s.id).toBeGreaterThan(0);
    }
  });

  it('refuses a file that would let more be claimed or built than it can', () => {
    const { schema: _, ...unversioned } = data;
    expect(() => parseFloorSystems(unversioned)).toThrow(/version/);
    expect(() => parseFloorSystems(changed('floor.doubletee', { slab: 'solid', beams: true }))).toThrow(/conceptual/);
    expect(() => parseFloorSystems(changed('floor.doubletee', { capabilities: { ...caps('floor.doubletee'), generate: 'yes' } }))).toThrow(/conceptual/);
    expect(() => parseFloorSystems(changed('floor.waffle', { capabilities: { ...caps('floor.waffle'), verify: 'yes' } }))).toThrow(/evidence/);
    expect(() => parseFloorSystems(changed('floor.waffle', { needs: [] }))).toThrow(/left to decide/);
    expect(() => parseFloorSystems(changed('floor.waffle', { sources: [] }))).toThrow(/comes from/);
    expect(() => parseFloorSystems(changed('floor.waffle', { spanM: [9, 7] }))).toThrow(/least, most/);
    expect(() => parseFloorSystems(changed('floor.waffle', { codes: ['aci'] }))).toThrow(/must be a list/);
    expect(() => parseFloorSystems(changed('floor.waffle', { verified: true }))).toThrow(/unknown field/);
    expect(() => parseFloorSystems(changed('floor.hollowcore.beams', { byCode: { 'en-1992-1-1': { maxSpanDepth: 40 } } }))).toThrow(/code of its own/);
    expect(() => parseFloorSystems(changed('floor.waffle', { byCode: { 'en-1992-1-1': { divisor: -1 } } }))).toThrow(/positive/);
    expect(() => parseFloorSystems(changed('floor.waffle', { id: 'floor.solid.beams' }))).toThrow(/twice/);
  });
});
