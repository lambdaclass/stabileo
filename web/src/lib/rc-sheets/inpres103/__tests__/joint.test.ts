/** Beam-column joints of a frame, by hand (2.4.2, 2.4.3): 50 cm columns between storeys of 3 m, 30 × 50 beams of 4.5 m. */
import { describe, expect, it } from 'vitest';
import type { Settings103 } from '../../../codes/inpres103/basis';
import { barArea } from '../../bars';
import type { BeamRow } from '../../beam-row';
import type { ColumnAdopted } from '../../types';
import type { ColumnRow } from '../../column-row';
import { slabPull } from '../beam';
import { jointChecks103, verticalSteel, type Framing103, type JointContext103 } from '../joint';
import type { SlabSteel } from '../types';

const S: Settings103 = { edition: '2021', ductility: 'full', mechanism: 'beams' };
const AS = { top: 4 * barArea(20), bottom: 2 * barArea(20) }, HOG = 480, SAG = 250, LN = 3.75, HALF = 0.375;
const fmt = (v: number, d = 6) => v.toFixed(d);

/** A beam from node `a` to `b`, `turn` from the plan's x. */
function beam(a: number, b: number, turn = 0, slab: SlabSteel[] = []): Framing103 {
  const steel = { top: [{ dia: 20, count: 4 }], bottom: [{ dia: 20, count: 2 }] }, mo = { neg: HOG, pos: SAG };
  const demand = { b: 0.3, h: 0.5, length: 4.5, supportHalf: { start: HALF, end: HALF }, line: { startNode: a, endNode: b }, inpres: { gravity: { max: 0, min: 0 }, quake: { start: [90], end: [-90], v: [40] } } };
  return { row: { b: 0.3, h: 0.5, demand, adopted: { ...steel, at: { start: steel, end: steel } } } as unknown as BeamRow, mo: { start: mo, end: mo }, way: [Math.cos(turn), Math.sin(turn)], slab };
}
const storey = (key: string, bottom: number, top: number, turn = 0) => ({ key, status: 'ok', verifications: [], checks: { ok: true }, demand: { b: 0.5, h: 0.5, length: 3, lu: 2.5, nodes: { bottom, top }, plan: { ez: [Math.cos(turn), Math.sin(turn)], ey: [-Math.sin(turn), Math.cos(turn)] } } }) as unknown as ColumnRow;
function shear(framing: Framing103[], o: { settings?: Partial<Settings103>; turn?: number; fc?: number; plane?: boolean } = {}) {
  const axis = { frame: o.plane ? 'plane' : 'space' }, rows = [storey('C1', 0, 1, o.turn), storey('C2', 1, 2, o.turn)];
  const c = { settings: { ...S, ...o.settings }, framing, fc: () => o.fc ?? 30, fy: 420, actions: new Map(rows.map((r) => [r.key, { x: axis, y: axis }])), moc: (r: ColumnRow) => (r.key === 'C1' ? { x: 300, y: 300 } : { x: 280, y: 280 }) } as unknown as JointContext103;
  const [under] = jointChecks103(rows, c, fmt), line = under!.verifications[0]!;
  const [vj, stress, most] = [/Vcol = ([\d.]+) kN/.exec(line.demand!) ?? /Vjh = ([\d.]+) kN/.exec(line.demand!), /vjh = ([\d.]+)/.exec(line.capacity!), /≤ ([\d.]+)/.exec(line.capacity!)].map((m) => Number(m![1]));
  return { vj: vj!, stress: stress!, most: most!, line, row: under! };
}
const pull = (as: number) => 1.4 * 420 * as * 0.1, vb = (HOG + SAG) / LN;

describe('the shear of a joint', () => {
  it('at an outer column, comes of the bars of the one beam, less the column over it and under it', () => {
    const { vj, stress, most, line } = shear([beam(1, 9)]), column = (2 * (HOG + vb * HALF)) / 6;
    expect(vj).toBeCloseTo(pull(AS.top) - column, 4);
    expect(stress).toBeCloseTo(vj / (0.5 * 0.5 * 1000), 4);
    expect(most).toBeCloseTo(0.2 * 30, 6);
    expect(line.ok).toBe(true);
  });

  it('at an inner one, adds the top bars of a beam and the bottom ones of the other', () => {
    const { vj } = shear([beam(1, 9), beam(8, 1)]);
    expect(vj).toBeCloseTo(pull(AS.top + AS.bottom) - (2 * (HOG + SAG + 2 * vb * HALF)) / 6, 4);
  });

  it('is the same whichever way the building and the beams are drawn', () => {
    const want = shear([beam(1, 9), beam(8, 1)]).vj;
    expect(shear([beam(9, 1, Math.PI), beam(1, 8, Math.PI)]).vj).toBeCloseTo(want, 6);
    for (const turn of [0.4, 1.3, 2.8]) expect(shear([beam(1, 9, turn), beam(8, 1, turn)], { turn }).vj).toBeCloseTo(want, 6);
  });

  it('counts the slab\'s bars that the beam pulls', () => {
    const slab: SlabSteel[] = [{ side: 1, perMetre: 4, hs: 0.12, depth: 0.03 }], area = slabPull({ b: 0.3, h: 0.5, length: 4.5 }, '2021', slab).area;
    expect(area).toBeGreaterThan(1);
    expect(shear([beam(1, 9, 0, slab)]).vj - shear([beam(1, 9)]).vj).toBeCloseTo(pull(area), 4);
  });

  it('is bounded by the frame in 2021 and by the concrete in 2005', () => {
    const of = (edition: Settings103['edition'], fc: number, plane = false) => shear([beam(1, 9)], { settings: { edition }, fc, plane }).most;
    expect([of('2021', 30), of('2021', 30, true), of('2021', 60)]).toEqual([6, 7.5, 10]);
    expect([of('2005', 25), of('2005', 40)]).toEqual([4, 5.2]);
  });

  it('fails the storey under it past that bound', () => {
    const { line, row } = shear([beam(1, 9), beam(8, 1)], { settings: { edition: '2005' }, fc: 20 });
    expect([line.ok, row.status, row.checks.ok]).toEqual([false, 'fail', false]);
  });

  it('comes of the columns where the frame hinges them', () => {
    const { vj } = shear([beam(1, 9)], { settings: { mechanism: 'storey' } });
    expect(vj).toBeCloseTo((300 + 280) / 0.5 - Math.min(600 / 2.5, 560 / 2.5), 4);
  });
});

it('keeps in the joint two fifths of a face\'s steel between the corners', () => {
  const a = { corner: 25, nx: 2, dx: 20, ny: 1, dy: 16 } as ColumnAdopted;
  expect(verticalSteel(a, 'x').has).toBeCloseTo(2 * barArea(16), 6);
  expect(verticalSteel(a, 'x').need).toBeCloseTo(0.4 * (2 * barArea(25) + 2 * barArea(20)), 6);
  expect(verticalSteel({ ...a, ring: 8 } as unknown as ColumnAdopted, 'x').need).toBe(0);
});
