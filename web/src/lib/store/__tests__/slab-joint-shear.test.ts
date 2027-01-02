import { beforeEach, expect, it, vi } from 'vitest';

const sheets = vi.hoisted(() => ({ rows: null as unknown, stale: false, floorStale: false, assemblies: [] as unknown[] }));
vi.mock('../rc-sheets-view.svelte', () => ({ sheetsRun: { get rows() { return sheets.rows; } }, sheetsStale: () => sheets.stale }));
vi.mock('../detailing.svelte', () => ({ detailingStore: { get assemblies() { return sheets.assemblies; }, get modelStale() { return sheets.floorStale; } } }));
import { slabJointShears } from '../slab-joint-shear';

const row = (nodeId: number, vu: number, position = 'interior', status = 'ok') => ({ vu, position, status, demand: { joint: { nodeId, columnElementId: nodeId + 100 } } });
beforeEach(() => { sheets.assemblies = []; sheets.stale = sheets.floorStale = false; sheets.rows = { punching: [row(1, 200), row(1, 350, 'edge'), row(2, 90)] }; });

it('reads the largest shear at each column from the concrete sheets when the floor design never ran', () => {
  expect(slabJointShears()).toEqual(new Map([
    [1, { Vu: 350, position: 'edge', comboName: null, columnElementId: 101, established: true }],
    [2, { Vu: 90, position: 'interior', comboName: null, columnElementId: 102, established: true }],
  ]));
});
it('reads nothing from sheets that are out of date', () => {
  sheets.stale = true;
  expect(slabJointShears().size).toBe(0);
});
it('keeps the floor design\'s own joints where it ran', () => {
  sheets.assemblies = [{ families: [{ family: 'slab', punching: [{ nodeId: 7, Vu: 40, position: 'corner', governingCombination: 'U1', columnElementId: 3, status: 'OK' }] }] }];
  expect([...slabJointShears().keys()]).toEqual([7]);
});
it.each([['before', 0], ['after', 1]])('a joint the sheets refuse in one row stays refused, whatever shear another row %s it reads', (_, place) => {
  const refused = [row(1, 0, 'interior', 'none'), row(2, 500, 'interior', 'none')], read = [row(1, 200), row(2, 90, 'edge', 'fail')];
  sheets.rows = { punching: place ? [...read, ...refused] : [...refused, ...read] };
  expect([...slabJointShears().values()].map((j) => [j.Vu, j.established])).toEqual([[0, false], [500, false]]);
});
it('a joint the floor design does not support is not established, with or without a shear; one it fails is', () => {
  const joint = (nodeId: number, Vu: number, status: string) => ({ nodeId, Vu, status, position: 'interior', governingCombination: 'U1', columnElementId: 3 });
  sheets.assemblies = [{ families: [{ family: 'slab', punching: [joint(1, 0, 'UNSUPPORTED'), joint(2, 300, 'UNSUPPORTED'), joint(3, 300, 'FAIL'), joint(4, 40, 'OK')] }] }];
  expect([...slabJointShears().values()].map((j) => j.established)).toEqual([false, false, true, true]);
});
it('a joint with openings near its column is marked, from the sheets and from the floor design, whichever of its shears is the largest', () => {
  sheets.rows = { punching: [{ ...row(1, 200), figure: { opening: { share: 0.1 } } }, row(1, 350), { ...row(2, 90), figure: {} }] };
  expect([...slabJointShears().values()].map((j) => [j.Vu, j.openings ?? false])).toEqual([[350, true], [90, false]]);
  const joint = (nodeId: number, openingLoss?: number) => ({ nodeId, Vu: 40, status: 'OK', position: 'interior', governingCombination: 'U1', columnElementId: 3, openingLoss });
  sheets.assemblies = [{ families: [{ family: 'slab', punching: [joint(1, 0.2), joint(2)] }] }];
  expect([...slabJointShears().values()].map((j) => j.openings ?? false)).toEqual([true, false]);
});
it('a floor design of an earlier model gives no shear: the current sheets do, and nothing does where they are out of date too', () => {
  sheets.assemblies = [{ families: [{ family: 'slab', punching: [{ nodeId: 1, Vu: 40, position: 'interior', governingCombination: 'U1', columnElementId: 3, status: 'OK' }] }] }];
  sheets.floorStale = true;
  expect(slabJointShears().get(1)).toMatchObject({ Vu: 350, columnElementId: 101 });
  sheets.stale = true;
  expect(slabJointShears().size).toBe(0);
});
