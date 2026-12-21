import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { draftBuilding } from '../draft';
import { parsePlanBuildingSpec } from '../plan-spec';
import { cutWells, wellOfBox } from '../stair-wells';
import { planHandoff } from '../../../plan-reading/handoff.svelte';
import { slabOutlines } from '../../../model/building/slab-outlines';
import type { ReadStair } from '../../../plan-reading/to-structure';

const box = (x0: number, y0: number, x1: number, y1: number): Array<[number, number]> => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const notes = (r: object) => ((r as { refused?: string[] }).refused ?? []).join('\n');
const area = (pts: Array<{ x: number; y: number }>) => Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]!; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;

describe('a slab over a stair well', () => {
  const well = wellOfBox({ min: [0, 1.33], max: [2.46, 4.84] });

  it('stays whole when it only meets the well along its edge', () => {
    expect(cutWells(box(-0.12, -0.12, 2.58, 1.33), [well])).toEqual({ kind: 'whole' });
  });

  it('is left out when it is the stairwell\'s own panel, the strips a wall thick beside the well going with it', () => {
    expect(cutWells(box(-0.12, 1.33, 2.58, 4.96), [well])).toEqual({ kind: 'open' });
  });

  it('keeps what lies beyond the well when it covers the well and the room in front', () => {
    const cut = cutWells(box(-0.12, -0.12, 2.58, 4.96), [well]);
    expect(cut.kind).toBe('pieces');
    if (cut.kind !== 'pieces') return;
    expect(cut.pieces).toHaveLength(1);
    const ys = cut.pieces[0]!.map((p) => p[1]);
    expect(Math.max(...ys)).toBeCloseTo(1.33, 6);
  });

  it('cannot leave open a well with slab all round it', () => {
    expect(cutWells(box(-3, -3, 6, 8), [well])).toEqual({ kind: 'hole' });
  });
});

describe('the stairs of a building drawn on a confirmed reading', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); planHandoff.send('', '', []); });

  const read = (storey: string, elevationM: number, toRoof = false): ReadStair => ({
    regionId: 'st', sheetId: 's', storey, elevationM, ...(toRoof ? { toRoof: true } : {}), shape: 'U', by: 'drawing', width: 1.14, risers: [9, null, 9], landingRun: 1.32,
    path: [[0.57, 1.36], [0.57, 4.18], [1.89, 4.18], [1.89, 1.36]], landings: [], well: { min: [0, 1.33], max: [2.46, 4.84] },
    rise: { heightM: 3, risers: 18, riser: 3 / 18, tread: 0.27, blondel: 0.6, ok: true },
  });
  const ring: Array<[number, number]> = [[-0.12, -0.12], [2.58, -0.12], [2.58, 4.96], [-0.12, 4.96]];
  const path = [[0.57, 1.4], [0.57, 4.1], [1.89, 4.1], [1.89, 1.4]];
  const building = (extra: { stairs?: Array<{ bottom: string; top: string }>; bulkhead?: boolean } = {}) => ({
    levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }, { name: 'Techo', elevation: 6 }, ...(extra.bulkhead ? [{ name: 'Casilla', elevation: 8.4 }] : [])],
    columns: ring.map((at) => ({ at, b: 0.24, h: 0.24, from: 'PB', to: extra.bulkhead ? 'Casilla' : 'Techo' })),
    beams: [...['P1', 'Techo', ...(extra.bulkhead ? ['Casilla'] : [])].flatMap((level) => ring.map((from, k) => ({ level, from, to: ring[(k + 1) % 4]!, b: 0.2, h: 0.4 }))),
      ...['P1', 'Techo'].map((level) => ({ level, from: [-0.12, 1.33], to: [2.58, 1.33], b: 0.2, h: 0.4 }))],
    slabs: [
      { level: 'P1', at: [1.2, 0.6], thickness: 0.12 },
      { level: 'Techo', outline: ring, thickness: 0.12 },
      ...(extra.bulkhead ? [{ level: 'Casilla', outline: ring, thickness: 0.1 }] : []),
    ],
    stairs: (extra.stairs ?? [{ bottom: 'PB', top: 'P1' }, { bottom: 'P1', top: 'Techo' }]).map((s) => ({ path, width: 1, ...s })),
  });
  const stairCount = () => [...modelStore.model.groups.values()].filter((g) => (g.data as { kind?: string } | undefined)?.kind === 'stair').length;
  const roofArea = () => slabOutlines().filter((o) => Math.abs(o.z - 6) < 1e-6).reduce((s, o) => s + area(o.pts), 0);

  it('stops at the top storey: the stair written from it on to the roof is not built, and the roof stays closed', () => {
    planHandoff.send('', '', [read('PB', 0)]);
    const r = draftBuilding(parsePlanBuildingSpec(building()));
    expect(stairCount()).toBe(1);
    expect(notes(r)).toMatch(/stair 2 .*no stair climbing from P1/);
    expect(roofArea()).toBeCloseTo(2.7 * 5.08, 3);
  });

  it('climbs on to the roof when the engineer said so, the roof slab open over its well', () => {
    planHandoff.send('', '', [read('PB', 0), read('P1', 3, true)]);
    const r = draftBuilding(parsePlanBuildingSpec(building()));
    expect(stairCount()).toBe(2);
    expect(roofArea()).toBeCloseTo(2.7 * (1.33 + 0.12), 3);
    expect(notes(r)).toMatch(/slab 2 .*cut around the stair well/);
    expect(notes(r)).toMatch(/stair 2 .*no bulkhead over its well/);
  });

  it('says nothing of a bulkhead when one covers the well', () => {
    planHandoff.send('', '', [read('PB', 0), read('P1', 3, true)]);
    const r = draftBuilding(parsePlanBuildingSpec(building({ bulkhead: true })));
    expect(stairCount()).toBe(2);
    expect(notes(r)).not.toMatch(/bulkhead/);
  });

  it('leaves the well open on the floor a stair arrives at, whatever slab the AI wrote over it', () => {
    planHandoff.send('', '', [read('PB', 0)]);
    const spec = building({ stairs: [{ bottom: 'PB', top: 'P1' }] });
    spec.slabs.push({ level: 'P1', at: [1.2, 3], thickness: 0.12 });
    const r = draftBuilding(parsePlanBuildingSpec(spec));
    expect(notes(r)).toMatch(/slab 3 .*over a stair well, which stays open/);
    expect(slabOutlines().filter((o) => Math.abs(o.z - 3) < 1e-6)).toHaveLength(1);
  });
});

describe('the stairs of a building drawn without a reading', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); planHandoff.send('', '', []); });

  it('give way to a closed roof: a stair written into it is not built', () => {
    const ring: Array<[number, number]> = [[0, 0], [6, 0], [6, 5], [0, 5]];
    const r = draftBuilding(parsePlanBuildingSpec({
      levels: [{ name: 'PB', elevation: 0 }, { name: 'Techo', elevation: 3 }],
      columns: ring.map((at) => ({ at, b: 0.25, h: 0.25, from: 'PB', to: 'Techo' })),
      beams: ring.map((from, k) => ({ level: 'Techo', from, to: ring[(k + 1) % 4]!, b: 0.2, h: 0.4 })),
      slabs: [{ level: 'Techo', outline: ring, thickness: 0.12 }],
      stairs: [{ path: [[1, 1], [1, 4]], width: 1, bottom: 'PB', top: 'Techo' }],
    }));
    expect(notes(r)).toMatch(/stair 1 .*closed roof/);
    expect(slabOutlines()).toHaveLength(1);
    expect(area(slabOutlines()[0]!.pts)).toBeCloseTo(30, 6);
  });
});
