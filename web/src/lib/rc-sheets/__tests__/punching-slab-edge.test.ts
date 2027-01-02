import { describe, expect, it } from 'vitest';
import { makeFmt } from '../format';
import { rulesFor } from '../codes';
import { punchingDemands } from '../demands';
import { jointPoint, punchingLegs, shortEdge } from '../punching-bars';
import type { PunchingRow } from '../punching-row';
import type { SheetCode } from '../types';

type XY = [number, number];
interface Joint {
  b?: number; h?: number; roll?: number; past?: number; pastY?: number | null; turn?: number; thickness?: number;
  offset?: unknown; beam?: { width: number; sides: 1 | 2; concrete: boolean }; v?: number; mx?: number; my?: number;
}
const fmt = makeFmt('.'), BAY = 6, Z = 3;
const none = { vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0, myStart: 0, mzStart: 0, releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false };

/** A column whose slab ends `past` metres beyond its axis towards −X, and `pastY` towards −Y unless it runs on, the whole plan turned. */
function demandOf(j: Joint) {
  const a = ((j.turn ?? 0) * Math.PI) / 180, at = (x: number, y: number): XY => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  const xs = [...new Set([-(j.past ?? 0), 0, BAY])], ys = [...new Set([-(j.pastY ?? BAY), 0, BAY])].map((y) => y + 0);
  const nodes = new Map<number, { id: number; x: number; y: number; z: number }>(), id = (ix: number, iy: number) => 10 + ix * 10 + iy;
  xs.forEach((x, ix) => ys.forEach((y, iy) => { const [px, py] = at(x, y); nodes.set(id(ix, iy), { id: id(ix, iy), x: px, y: py, z: Z }); }));
  nodes.set(1, { id: 1, x: 0, y: 0, z: 0 });
  const quads = new Map<number, unknown>();
  for (let ix = 0; ix + 1 < xs.length; ix++) for (let iy = 0; iy + 1 < ys.length; iy++) quads.set(100 + quads.size, { id: 100 + quads.size, nodes: [id(ix, iy), id(ix + 1, iy), id(ix + 1, iy + 1), id(ix, iy + 1)], thickness: j.thickness ?? 0.22 });
  const ix0 = xs.findIndex((x) => x === 0), iy0 = ys.findIndex((y) => y === 0), head = id(ix0, iy0);
  const elements = new Map<number, unknown>([[1, { id: 1, nodeI: 1, nodeJ: head, sectionId: 1, ...(j.roll ? { rollAngle: j.roll } : {}), ...(j.offset ? { offset: j.offset } : {}) }]]);
  const beams = j.beam ? [id(ix0, ys.length - 1), id(ix0, 0)].slice(0, j.beam.sides) : [];
  beams.forEach((n, i) => elements.set(2 + i, { id: 2 + i, nodeI: head, nodeJ: n, sectionId: 2 }));
  return punchingDemands({
    nodes, elements, sections: new Map([[1, { id: 1, b: j.b ?? 0.35, h: j.h ?? 0.35 }], [2, { id: 2, b: j.beam?.width ?? 0.2, h: 0.5 }]]), supportNodes: new Set([1]), shells: { nodes, quads },
    groups: [{ id: 1, name: 'C1', kind: 'column', elements: [1], quads: [], plates: [] }, ...(j.beam?.concrete ? [{ id: 2, name: 'V1', kind: 'beam', elements: beams.map((_, i) => 2 + i), quads: [], plates: [] }] : [])],
    sets: [{ name: 'U', result: { elementForces: [{ elementId: 1, length: Z, nStart: -(j.v ?? 100), nEnd: -(j.v ?? 100), ...none, mzEnd: j.mx ?? 0, myEnd: j.my ?? 0 }] } }],
  } as never)[0]!;
}
const rowOf = (code: SheetCode, j: Joint) => rulesFor(code).punchingRow(demandOf(j), { fc: 30, fy: 420, cover: 0.02, topBarDia: 12 }, fmt) as PunchingRow;
const D = 0.22 - 0.02 - 0.012;

const TABULATED: SheetCode[] = ['cirsoc201-2025', 'aci318-19', 'nsr10-c-2010', 'ds60-2011', 'bnbc2020-concrete', 'sni2847-2019', 'e060-2009', 'ntc-concreto-2023', 'is456-2000', 'ts500-2000'] as SheetCode[];
const EC2: SheetCode[] = ['en1992-1-1', 'bs-en1992-1-1', 'ce2021-concrete', 'ntc2018-concrete'] as SheetCode[];

describe('the joint reads its slab edge from the model', () => {
  it('ends the slab at the column axis where the mesh ends there', () => {
    expect(demandOf({}).joint.edges).toContainEqual(expect.objectContaining({ side: 'nx', at: 0 }));
    expect(rowOf('aci318-19', {}).figure).toMatchObject({ position: 'edge', open: { nx: 0 } });
    expect(rowOf('aci318-19', {}).figure!.bo).toBeCloseTo(2 * (0.175 + D / 2) + 0.35 + D, 9);
  });

  it('reaches the outer face with the slab drawn out to it', () => {
    expect(rowOf('aci318-19', { past: 0.175 }).figure!.bo).toBeCloseTo(2 * (0.35 + D / 2) + 0.35 + D, 9);
  });

  it('measures the edge from the centre of a column standing off its node', () => {
    const d = demandOf({ offset: { frame: 'global', i: { x: 0.175, y: 0, z: 0 }, j: { x: 0.175, y: 0, z: 0 } } });
    expect(d.joint.centre!.x).toBeCloseTo(0.175, 9);
    expect(d.joint.edges!.find((e) => e.side === 'nx')!.at).toBeCloseTo(0.175, 9);
  });

  it('carries the concrete to the outer face of a concrete beam along all the edge', () => {
    const at = (beam: Joint['beam']) => rowOf('aci318-19', { beam }).figure!.open!.nx!;
    expect(at({ width: 0.3, sides: 2, concrete: true })).toBeCloseTo(0.15, 9);
    expect(at({ width: 0.3, sides: 1, concrete: true })).toBeCloseTo(0, 9);
    expect(at({ width: 0.3, sides: 2, concrete: false })).toBeCloseTo(0, 9);
  });

  it('lays a column 30 × 60 as it stands: its depth along X, along Y once rolled', () => {
    const straight = demandOf({ b: 0.3, h: 0.6 }).joint, rolled = demandOf({ b: 0.3, h: 0.6, roll: 90 }).joint;
    expect([straight.b, straight.h]).toEqual([0.6, 0.3]);
    expect([rolled.b, rolled.h]).toEqual([0.3, 0.6]);
    expect(rowOf('aci318-19', { b: 0.3, h: 0.6 }).figure!.bo).toBeCloseTo(2 * (0.3 + D / 2) + 0.3 + D, 9);
    expect(rowOf('aci318-19', { b: 0.3, h: 0.6, roll: 90 }).figure!.bo).toBeCloseTo(2 * (0.15 + D / 2) + 0.6 + D, 9);
  });
});

describe('every code that checks the joint checks the slab that is there', () => {
  it.each(TABULATED)('%s: an edge at the axis carries less than one at the outer face, and the sheet says where it is', (code) => {
    const load = { v: 200, mx: 10, my: 30 };
    for (const corner of [false, true]) {
      const axis = rowOf(code, { ...load, pastY: corner ? 0 : null }), face = rowOf(code, { ...load, past: 0.175, pastY: corner ? 0.175 : null }), inner = rowOf(code, { ...load, past: BAY });
      expect(axis.figure!.bo).toBeLessThan(face.figure!.bo);
      expect(axis.utilization).toBeGreaterThan(face.utilization * 1.05);
      expect(face.utilization).toBeGreaterThan(inner.utilization);
      const step = (r: PunchingRow) => r.steps.flatMap((g) => g.steps).find((s) => s.label === 'rcSheets.s.punchEdge')?.value;
      expect(step(axis)).toBe(corner ? '0.0 · 0.0 cm' : '0.0 cm');
      expect(step(face)).toBe(corner ? '17.5 · 17.5 cm' : '17.5 cm');
      expect(step(inner)).toBeUndefined();
    }
  });

  it.each(EC2)('%s: passes no edge joint on perimeter the slab does not have', (code) => {
    const axis = rowOf(code, { v: 150 }), face = rowOf(code, { v: 150, past: 0.175 });
    expect(axis.figure!.bo).toBeCloseTo(0.35 + 0.35 + 2 * Math.PI * D, 9);
    expect(face.figure!.bo).toBeCloseTo(0.35 + 2 * 0.35 + 2 * Math.PI * D, 9);
    expect(axis.utilization).toBeGreaterThan(face.utilization);
  });

  it.each([...TABULATED, ...EC2])('%s: an interior column does not move', (code) => {
    const r = rowOf(code, { past: BAY, v: 200 });
    expect(r.figure!.position).toBe('interior');
    expect(r.figure!.open ?? {}).toEqual({});
  });

  it('gives the same joint whichever way the plan is turned', () => {
    const load = { v: 200, b: 0.3, h: 0.6 }, base = rowOf('aci318-19', load);
    for (const turn of [90, 180, 270, 30]) {
      const r = rowOf('aci318-19', { ...load, turn, roll: turn });
      expect(r.figure!.bo).toBeCloseTo(base.figure!.bo, 9);
      expect(r.utilization).toBeCloseTo(base.utilization, 9);
    }
  });

  it('takes the same moment about the same global axis whether the section is square to it or rolled a quarter', () => {
    const one = demandOf({ b: 0.3, h: 0.6, mx: 20, my: 0 }).joint.forces[0]!;
    expect(Math.abs(one.unbalancedMomentX)).toBeCloseTo(20, 9);
    expect(one.unbalancedMomentY).toBeCloseTo(0, 9);
    const rolled = demandOf({ b: 0.3, h: 0.6, roll: 90, mx: 20, my: 0 }).joint.forces[0]!;
    expect(rolled.unbalancedMomentX).toBeCloseTo(0, 9);
    expect(Math.abs(rolled.unbalancedMomentY)).toBeCloseTo(20, 9);
  });
});

describe('a column turned away from the slab edge', () => {
  const label = (code: SheetCode, j: Joint) => { const r = rowOf(code, j); return [r.status, r.verifications[0]!.label]; };

  it.each([...TABULATED, ...EC2])('%s gives no verdict past 2° and says it is the edge', (code) => {
    for (const pastY of [null, 0]) for (const roll of [3, 30, 45, 60, 87]) expect(label(code, { v: 20, pastY, roll }), `${pastY} ${roll}`).toEqual(['none', 'rcSheets.v.punchingAskew']);
    for (const pastY of [null, 0]) for (const roll of [0, 1, 89, 90]) expect(label(code, { v: 20, pastY, roll })[1], `${pastY} ${roll}`).not.toBe('rcSheets.v.punchingAskew');
  });

  it('draws no section for it, and leaves a column inside the slab as it was', () => {
    expect(rowOf('aci318-19', { v: 20, roll: 30 }).figure).toBeUndefined();
    const inside = { v: 20, past: BAY };
    expect(rowOf('aci318-19', { ...inside, roll: 30 }).utilization).toBeCloseTo(rowOf('aci318-19', inside).utilization, 9);
    expect(rowOf('aci318-19', { ...inside, roll: 30 }).status).toBe('ok');
  });
});

describe('what is drawn stays inside the slab', () => {
  it.each([[0, null, 260], [0, 0, 120], [0.175, null, 400], [0.1, 0.05, 160]] as const)('stirrup legs, slab ending %s and %s past the axis', (past, pastY, v) => {
    for (const turn of [0, 30]) {
      const j: Joint = { past, pastY, turn, roll: turn, v, thickness: 0.3, my: 20 }, r = rowOf('aci318-19', j), legs = punchingLegs(r.figure!), a = (turn * Math.PI) / 180;
      expect(legs.length, 'the joint needs stirrups for this to prove anything').toBeGreaterThan(0);
      for (const leg of legs) {
        const [X, Y] = jointPoint(r.demand.joint, leg), x = X * Math.cos(a) + Y * Math.sin(a), y = -X * Math.sin(a) + Y * Math.cos(a);
        expect(x).toBeGreaterThanOrEqual(-past - 1e-9);
        expect(y).toBeGreaterThanOrEqual(-(pastY ?? BAY) - 1e-9);
      }
    }
  });

  it('warns only where the slab stops short of the outer face', () => {
    expect(shortEdge(rowOf('aci318-19', {}).figure!)).toBe(0);
    expect(shortEdge(rowOf('aci318-19', { past: 0.1 }).figure!)).toBeCloseTo(0.1, 9);
    expect(shortEdge(rowOf('aci318-19', { past: 0.175 }).figure!)).toBeNull();
    expect(shortEdge(rowOf('aci318-19', { past: BAY }).figure!)).toBeNull();
  });
});
