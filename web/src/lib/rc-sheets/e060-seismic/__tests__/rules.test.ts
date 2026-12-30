import { describe, expect, it } from 'vitest';
import { effectiveJointArea } from '../../../engine/design/seismic/frame-checks';
import { wallPlaces } from '../../wall-stack';
import { capacityShear, endRoom, jointDiameters, throughJoint, widthLimit } from '../beam';
import { columnCapacity } from '../column';
import { ashPerMetre, beamHoopSpacing, columnHoopSpacing, columnOutsideSpacing, concreteAllowed, confinedLength, frameOf, lapHoopSpacing, leastHoop, E060_SYSTEMS, REDUCTION } from '../rules';
import { crackingDemand, jointFriction, plasticHeight, raisedShear, yields } from '../wall';

describe('the hoops along a lap', () => {
  it('d/4 up to 150 mm in special frames (21.5.2.3), d/2 under 21.4 (21.4.4.5)', () => {
    expect(lapHoopSpacing('special', 0.44)).toBeCloseTo(0.11, 9);
    expect(lapHoopSpacing('special', 0.8)).toBe(0.15);
    expect(lapHoopSpacing('limited', 0.44)).toBeCloseTo(0.22, 9);
  });
});

describe('E.060 21.1, 21.2: which rules a building follows', () => {
  it('frames and type II duals take 21.5 to 21.7; walls and type I duals, 21.4', () => {
    expect(E060_SYSTEMS.map(frameOf)).toEqual(['special', 'special', 'limited', 'limited']);
    expect(E060_SYSTEMS.map((s) => REDUCTION[s])).toEqual([8, 7, 7, 6]);
  });
  it('21.3.2: concrete from 21 to 55 MPa, both included', () => {
    expect([20.9, 21, 35, 55, 55.1].map(concreteAllowed)).toEqual([false, true, true, true, false]);
  });
  it('hoops of 8 mm to 5/8", 3/8" to 1" and 1/2" past it; a special beam starts at 3/8"', () => {
    expect([12, 16, 19, 25, 28].map((x) => leastHoop(x, 'limited', 'beam'))).toEqual([8, 8, 9.5, 9.5, 12.7]);
    expect(leastHoop(12, 'special', 'beam')).toBe(9.5);
    expect(leastHoop(16, 'special', 'column')).toBe(8);
  });
});

describe('spacing of the hoops, by hand', () => {
  it('21.5.3.2: d = 0.54, 5/8" bars and 3/8" hoops: min(0.135; 0.128; 0.228; 0.30)', () => {
    expect(beamHoopSpacing('special', 0.54, 16, 9.5).value).toBeCloseTo(0.128, 12);
    expect(beamHoopSpacing('special', 0.44, 16, 9.5).value).toBeCloseTo(0.11, 12);
  });
  it('21.4.4.4: d/4 need not go under 15 cm, 10·db', () => {
    expect(beamHoopSpacing('limited', 0.44, 16, 9.5).value).toBeCloseTo(0.15, 12);
    expect(beamHoopSpacing('limited', 0.44, 12, 9.5).value).toBeCloseTo(0.12, 12);
    expect(beamHoopSpacing('limited', 0.9, 25, 9.5).value).toBeCloseTo(0.225, 12);
  });
  it('21.6.4.2: a third of the least side, 6·db, 10 cm; 21.4.5.3: half of it, 8·db, 10 cm', () => {
    expect(columnHoopSpacing('special', 0.27, 25).value).toBeCloseTo(0.09, 12);
    expect(columnHoopSpacing('special', 0.4, 16).value).toBeCloseTo(0.096, 12);
    expect(columnHoopSpacing('special', 0.6, 25).value).toBeCloseTo(0.1, 12);
    expect(columnHoopSpacing('limited', 0.3, 12).value).toBeCloseTo(0.096, 12);
    expect(columnHoopSpacing('limited', 0.6, 25).value).toBeCloseTo(0.1, 12);
  });
  it('21.6.4.4: Lo is the greatest of the sides, ln/6 and 50 cm', () => {
    expect(confinedLength(0.3, 0.4, 2.4)).toBeCloseTo(0.5, 12);
    expect(confinedLength(0.3, 0.7, 2.4)).toBeCloseTo(0.7, 12);
    expect(confinedLength(0.3, 0.4, 4.2)).toBeCloseTo(0.7, 12);
  });
  it('past Lo the hoops are never asked closer than in it', () => {
    for (const frame of ['special', 'limited'] as const) for (const side of [0.3, 0.4, 0.8]) for (const db of [12, 16, 25]) {
      expect(columnOutsideSpacing(frame, { minDim: side, d: side - 0.06, thinnest: db, hoop: 9.5 }).value).toBeGreaterThanOrEqual(columnHoopSpacing(frame, side, db).value - 1e-12);
    }
  });
  it('past Lo the shear\'s d/2 holds in a slim column of either system', () => {
    for (const frame of ['special', 'limited'] as const) expect(columnOutsideSpacing(frame, { minDim: 0.25, d: 0.19, thinnest: 25, hoop: 9.5 }).value).toBeCloseTo(0.095, 12);
  });
  it('21.6.4.1 (b): 40 × 40, 4 cm of cover, f\'c 21, fy 420: 0.3·(Ag/Ach − 1) governs', () => {
    const got = ashPerMetre({ core: 0.31, ag: 0.16, ach: 0.1024, fc: 21, fy: 420 });
    expect(got).toBeCloseTo(0.3 * 0.31 * 21 / 420 * (0.16 / 0.1024 - 1) * 1e4, 9);
    expect(ashPerMetre({ core: 0.9, ag: 1, ach: 0.95, fc: 21, fy: 420 })).toBeCloseTo(0.09 * 0.9 * 21 / 420 * 1e4, 9);
  });
});

describe('capacity shear, by hand', () => {
  const ends = [{ pos: 100, neg: 180 }, { pos: 90, neg: 160 }];
  it('21.5.4.1: 1.25·max(180 + 90; 100 + 160)/5 + 60', () => {
    expect(capacityShear(ends, 1.25, 5, 60)).toMatchObject({ sway: 67.5, ve: 127.5, byLoads: false });
  });
  it('is the same read from the other end, and grows with either moment', () => {
    expect(capacityShear([...ends].reverse(), 1.25, 5, 60).ve).toBeCloseTo(127.5, 12);
    expect(capacityShear([{ pos: 100, neg: 190 }, ends[1]!], 1.25, 5, 60).ve).toBeGreaterThan(127.5);
  });
  it('21.4.3: the lesser of (a) and (b)', () => {
    expect(capacityShear(ends, 1, 5, 60, 200)).toMatchObject({ ve: 114, byLoads: false });
    expect(capacityShear(ends, 1, 5, 60, 90)).toMatchObject({ ve: 90, byLoads: true });
  });
  it('an unknown gravity shear stays unknown: it never reads as none', () => {
    expect(capacityShear(ends, 1.25, 5, NaN).ve).toBeNaN();
  });
  it('columns: 2·1.25·200/2.5, never under the analysis', () => {
    expect(columnCapacity(200, 1.25, 2.5, 50)).toBeCloseTo(200, 12);
    expect(columnCapacity(200, 1.25, 2.5, 260)).toBe(260);
    expect(columnCapacity(200, 1, 2.5, 50, 120)).toBe(120);
    expect(columnCapacity(200, 1, 2.5, 150, 120)).toBe(150);
  });
});

describe('a beam at its columns', () => {
  const col = (half: number) => ({ kind: 'column' as const, half });
  const line = (index: number, spans: number) => ({ group: 1, index, spans, startNode: 1, endNode: 2, lineName: 'V' });
  it('21.7.2.4: 20·db only where the bars run through', () => {
    const d = { ends: { start: col(0.15), end: col(0.2) } } as never as Parameters<typeof throughJoint>[0];
    expect(throughJoint({ ...d, line: line(0, 1) })).toBe(Infinity);
    expect(throughJoint({ ...d, line: line(0, 2) })).toBeCloseTo(20, 9);
    expect(throughJoint({ ...d, line: line(1, 3) })).toBeCloseTo(15, 9);
    expect(jointDiameters([12, 16, 20, 25], 'frames', [{ ...d, line: line(0, 2) }])).toEqual([12, 16, 20]);
    expect(jointDiameters([16, 20], 'frames', [{ ...d, line: line(1, 3) }])).toEqual([16]);
    expect(jointDiameters([12, 25], 'dual1', [{ ...d, line: line(1, 3) }])).toEqual([12, 25]);
  });
  it('21.5.1.4: ¾·h past each side of the column across it', () => {
    const d = { h: 0.5, ends: { start: col(0.2), end: { kind: 'free', half: 0 } }, posts: { start: { b: 0.3, h: 0.4 } } } as never as Parameters<typeof widthLimit>[0];
    expect(widthLimit(d)).toBeCloseTo(0.3 + 1.5 * 0.5, 12);
  });
  it('21.7.2.4 is about columns: a wall the beam crosses leaves its bars free', () => {
    const d = { ends: { start: { ...col(0.1), wall: true }, end: col(0.25) }, line: line(1, 3) } as never as Parameters<typeof throughJoint>[0];
    expect(throughJoint(d)).toBeCloseTo(25, 9);
    expect(jointDiameters([10, 16, 25], 'frames', [d])).toEqual([10, 16, 25]);
  });
  it('a column off its node is as deep as the same column on it, whichever way it stands', () => {
    const room = (half: number, outer?: number) => {
      const held = { kind: 'column', half, ...(outer === undefined ? {} : { outer }) }, free = { kind: 'free', half: 0 };
      const at = (index: number, spans: number, ends: object) => ({ h: 0.5, ends, posts: { start: { b: 0.3, h: 0.4 } }, line: line(index, spans) }) as never as Parameters<typeof widthLimit>[0] & Parameters<typeof throughJoint>[0];
      return [throughJoint(at(1, 2, { start: held, end: free })), endRoom([at(0, 1, { start: held, end: free })], 0.03, 8), widthLimit(at(0, 1, { start: held, end: free }))];
    };
    const centred = room(0.2);
    expect(centred[0]).toBeCloseTo(20, 9);
    for (const [half, outer] of [[0.3, 0.1], [0.1, 0.3], [0, 0.4], [0.4, 0]] as const) room(half, outer).forEach((x, i) => expect(x, `${half} + ${outer}`).toBeCloseTo(centred[i]!, 9));
  });
  it('21.7.4.1: the joint is as wide as the column, or as the beam and the joint\'s depth', () => {
    expect(effectiveJointArea({ b: 0.4, h: 0.4 }, [{ b: 0.3 }])).toBeCloseTo(0.16, 12);
    expect(effectiveJointArea({ b: 0.9, h: 0.3 }, [{ b: 0.25 }])).toBeCloseTo(0.55 * 0.3, 12);
    expect(effectiveJointArea({ b: 0.9, h: 0.3 }, [{ b: 0.9 }])).toBeCloseTo(0.27, 12);
  });
});

describe('E.060 21.9, by hand', () => {
  const combo = (over: object) => ({ combo: 'S', seismic: true, pu: 500, mu: 3000, vu: 200, muV: 0, muH: 0, ...over });
  it('(21-5): Mn/Mua between 1 and R', () => {
    expect(raisedShear(200, 3000, 4500, 6)).toBeCloseTo(300, 12);
    expect(raisedShear(200, 3000, 2000, 6)).toBe(200);
    expect(raisedShear(200, 100, 4500, 6)).toBe(1200);
    expect(raisedShear(200, 0, 4500, 6)).toBe(1200);
  });
  it('the wall yields up to ℓm, Mu/(4·Vu) or two storeys, whichever is more', () => {
    expect(plasticHeight(3, [combo({})])).toBeCloseTo(3.75, 12);
    expect(plasticHeight(5, [combo({})])).toBe(5);
    expect(plasticHeight(3, [combo({ seismic: undefined })])).toBe(3);
    expect([{ storey: 0, above: 0 }, { storey: 1, above: 3 }, { storey: 2, above: 6 }].map((p) => yields({ ...p, plastic: 3.75 }))).toEqual([true, true, false]);
    expect(yields({ storey: 2, above: 6, plastic: 7 })).toBe(true);
    expect(yields(undefined)).toBe(true);
  });
  it('21.9.6.5: Mcr = Ig·(0.63·√f\'c + Pu/Ag)/yt, only where the edge cracks', () => {
    const d = { length: 3, thickness: 0.2 }, w = 0.2 * 9 / 6;
    expect(crackingDemand(d, { fc: 25 }, 600, 3000)).toBeCloseTo((3.15 + 1) * w * 1000, 6);
    expect(crackingDemand(d, { fc: 25 }, 600, 1200)).toBe(0);
    expect(crackingDemand(d, { fc: 25 }, -3000, 0)).toBe(0);
  });
  it('(21-7): 0.85·1.0·(Nu + Av·fy), up to 0.2·f\'c and 5.5 MPa', () => {
    const d = { length: 3, thickness: 0.2 };
    expect(jointFriction(d, { fc: 21, fy: 420 }, 20e-4, 500)).toBeCloseTo(0.85 * (500 + 840), 9);
    expect(jointFriction(d, { fc: 21, fy: 420 }, 0.05, 5000)).toBeCloseTo(0.85 * 0.2 * 21 * 600, 6);
    expect(jointFriction(d, { fc: 35, fy: 420 }, 0.05, 5000)).toBeCloseTo(0.85 * 5.5 * 600, 6);
  });
  it('each storey counted from its wall\'s own base', () => {
    const wall = (key: string, z: number, x = 0) => ({ key, z, height: 3, plan: { x1: x, y1: 0, x2: x + 3, y2: 0 } }) as never as Parameters<typeof wallPlaces>[0][number];
    const got = wallPlaces([wall('c', 7), wall('a', 1), wall('b', 4), wall('z', 4, 9)], (w) => (w.key === 'a' ? 5 : 1));
    expect(got.get('a')).toEqual({ above: 0, storey: 0, plastic: 5 });
    expect(got.get('c')).toEqual({ above: 6, storey: 2, plastic: 5 });
    expect(got.get('z')).toEqual({ above: 0, storey: 0, plastic: 1 });
  });
});
