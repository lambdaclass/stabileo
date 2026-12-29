import { beforeEach, expect, it, vi } from 'vitest';

const sheets = vi.hoisted(() => ({ rows: null as unknown, stale: false, assemblies: [] as unknown[] }));
vi.mock('../rc-sheets-view.svelte', () => ({ sheetsRun: { get rows() { return sheets.rows; } }, sheetsStale: () => sheets.stale }));
vi.mock('../detailing.svelte', () => ({ detailingStore: { get assemblies() { return sheets.assemblies; } } }));
import { slabJointShears } from '../slab-joint-shear';

const row = (nodeId: number, vu: number, position = 'interior') => ({ vu, position, demand: { joint: { nodeId, columnElementId: nodeId + 100 } } });
beforeEach(() => { sheets.assemblies = []; sheets.stale = false; sheets.rows = { punching: [row(1, 200), row(1, 350, 'edge'), row(2, 90)] }; });

it('reads the largest shear at each column from the concrete sheets when the floor design never ran', () => {
  expect(slabJointShears()).toEqual(new Map([
    [1, { Vu: 350, position: 'edge', comboName: null, columnElementId: 101 }],
    [2, { Vu: 90, position: 'interior', comboName: null, columnElementId: 102 }],
  ]));
});
it('reads nothing from sheets that are out of date', () => {
  sheets.stale = true;
  expect(slabJointShears().size).toBe(0);
});
it('keeps the floor design\'s own joints where it ran', () => {
  sheets.assemblies = [{ families: [{ family: 'slab', punching: [{ nodeId: 7, Vu: 40, position: 'corner', governingCombination: 'U1', columnElementId: 3 }] }] }];
  expect([...slabJointShears().keys()]).toEqual([7]);
});
