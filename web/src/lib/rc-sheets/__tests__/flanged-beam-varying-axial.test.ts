/**
 * A beam with a flange whose axial force varies along it: the moment about mid-depth, M − N·e, turns
 * elsewhere than M. The largest of each sign is compared with a sweep of the two written here from
 * equilibrium, at 20 000 points and at both sides of each axial load. T 90×55 cm, web 25 cm, flange 12 cm, whose
 * centroid is (65·12·21,5)/(25·55 + 65·12) = 7,78 cm over mid-depth.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as stationForces from '../../engine/station-forces';
import { DIAGRAM_EXTREMA_UNAVAILABLE } from '../../engine/member-diagram';
import type { ElementForces3D } from '../../engine/types-3d';
import { beamDemands, designStations, type DemandInput } from '../demands';

const E = (65 * 12 * 21.5) / (25 * 55 + 65 * 12) / 100;
const TEE = { id: 1, shape: 'T', b: 0.9, h: 0.55, tw: 0.25, tf: 0.12 };

/** A member from its start: N, M (sagging) and V there, `w` kN/m downwards and axial loads towards its end, `ax` kN/m over [a, b] m and `p` kN at `at` m. */
interface Member { L: number; n?: number; m?: number; v: number; w: number; ax?: { q: number; a: number; b: number }; push?: { p: number; at: number }; down?: boolean }

const momentAt = (o: Member, x: number) => (o.m ?? 0) + o.v * x - (o.w * x * x) / 2;
const axialAt = (o: Member, x: number) => (o.n ?? 0) - (o.ax ? o.ax.q * Math.max(0, Math.min(x, o.ax.b) - o.ax.a) : 0) - (o.push && x > o.push.at ? o.push.p : 0);

function forces(o: Member, id: number, turn: 1 | -1): ElementForces3D {
  const { L } = o;
  return {
    elementId: id, length: L, nStart: o.n ?? 0, nEnd: axialAt(o, L + 1e-12), myStart: turn * (o.m ?? 0), myEnd: turn * momentAt(o, L), mzStart: 0, mzEnd: 0, mxStart: 0, mxEnd: 0,
    vyStart: 0, vyEnd: 0, vzStart: turn * o.v, vzEnd: turn * (o.v - o.w * L), hingeStart: false, hingeEnd: false, qYI: 0, qYJ: 0, qZI: -turn * o.w, qZJ: -turn * o.w,
    distributedLoadsY: [], distributedLoadsZ: [{ qI: -turn * o.w, qJ: -turn * o.w, a: 0, b: L }], pointLoadsY: [], pointLoadsZ: [],
    ...(o.ax ? { distributedLoadsX: [{ qI: o.ax.q, qJ: o.ax.q, a: o.ax.a, b: o.ax.b }] } : {}), ...(o.push ? { pointLoadsX: [{ a: o.push.at, p: o.push.p }] } : {}),
  } as unknown as ElementForces3D;
}

/** A beam of `members` in a row at `slope`, the ones marked `down` drawn from their far end, whose forces are then given from there. */
function demand(members: readonly Member[], { section = TEE as Record<string, unknown>, slope = 0, more = {} as Partial<DemandInput> } = {}) {
  let along = 0;
  const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 3 }]]);
  members.forEach((o, k) => { along += o.L; nodes.set(k + 2, { id: k + 2, x: along * Math.cos(slope), y: 0, z: 3 + along * Math.sin(slope) }); });
  const turn = section.rotation === 180 ? -1 : 1;
  const result = { elementForces: members.map((o, k) => forces(o, k + 1, turn)) };
  return beamDemands({
    nodes, elements: new Map(members.map((o, k) => [k + 1, { id: k + 1, nodeI: o.down ? k + 2 : k + 1, nodeJ: o.down ? k + 1 : k + 2, sectionId: 1 }])), sections: new Map([[1, section]]),
    supportNodes: new Set([1, members.length + 1]), shells: { nodes }, groups: [{ id: 1, name: 'V1', kind: 'beam', elements: members.map((_, k) => k + 1), quads: [], plates: [] }],
    sets: [{ name: 'U', result }], ...more,
  } as unknown as DemandInput)[0]!.combos[0]!;
}

/** The largest moment of each sign about mid-depth, `e` under the axis. */
function swept(members: readonly Member[], e = E, factor = 1): [number, number] {
  let pos = 0, neg = 0;
  for (const o of members) {
    const edges = [o.push?.at, o.ax?.a, o.ax?.b].filter((x) => x !== undefined).flatMap((x) => [x, Math.min(o.L, x + 1e-10)]);
    for (const x of [...Array.from({ length: 20001 }, (_, i) => (o.L * i) / 20000), ...edges]) {
      const m = factor * momentAt(o, x) - axialAt(o, x) * e;
      pos = Math.max(pos, m); neg = Math.max(neg, -m);
    }
  }
  return [pos, neg];
}

function holds(got: { mPos: number; mNeg: number }, [pos, neg]: [number, number], name = ''): void {
  for (const [value, most] of [[got.mPos, pos], [got.mNeg, neg]] as const) {
    expect(value, name).toBeGreaterThanOrEqual(most - 1e-8);
    expect(value, name).toBeLessThanOrEqual(most + 2e-6 * Math.max(1, most));
  }
}
const simple = (L: number, w: number, more: Partial<Member> = {}): Member => ({ L, w, v: (w * L) / 2, ...more });

describe('the largest moments about mid-depth of a T whose axial force varies', () => {
  it('in an inclined beam under its own load, whichever end it is drawn from', () => {
    for (const degrees of [10, 20, 30, 45]) for (const L of [4, 6]) for (const down of [false, true]) {
      const a = (degrees * Math.PI) / 180, w = 30 * Math.cos(a), q = (down ? 1 : -1) * 30 * Math.sin(a);
      const o = simple(L, w, { down, n: q * L / 2, ax: { q, a: 0, b: L } });
      holds(demand([o], { slope: a }), swept([o]), `${degrees}° ${L} m ${down}`);
    }
  });

  it('with an axial load along the whole beam or a part of it, sagging and hogging, either way up', () => {
    for (const q of [20, 43, 100, -43]) for (const m of [0, -80]) for (const [a, b] of [[0, 6], [1, 2.9], [2.5, 6], [3.2, 4.1]] as const) for (const rotation of [0, 180]) {
      const o = simple(6, 22, { m, n: q > 0 ? 60 : -60, ax: { q, a, b } });
      holds(demand([o], { section: { ...TEE, rotation } }), swept([o], rotation ? -E : E), `${q} kN/m ${m} kN·m ${a}-${b} ${rotation}°`);
    }
  });

  it('in an inverted L, and with a hogging moment that is largest inside the span', () => {
    const o: Member = { L: 6, w: -22, v: -66, m: 10, n: 40, ax: { q: 50, a: 0, b: 6 } };
    holds(demand([o], { section: { ...TEE, shape: 'invL' } }), swept([o]));
  });

  it('with an axial load at a point, whose two sides are both read', () => {
    for (const at of [1.1, 2.9, 3, 4.7]) for (const p of [90, -90]) {
      const o = simple(6, 22, { m: -30, n: 50, push: { p, at } });
      holds(demand([o]), swept([o]), `${p} kN at ${at} m`);
    }
  });

  it('in a span of several members, one of them drawn the other way', () => {
    const first = simple(6, 22, { L: 3, v: 66, n: 45, ax: { q: 30, a: 0, b: 3 } });
    const second: Member = { L: 3, w: 22, v: 66, n: -45 - 90, ax: { q: -30, a: 0, b: 3 }, down: true };
    holds(demand([first, second]), swept([first, second]));
  });

  it('with the moment of a soft storey, which the axial force does not take', () => {
    const o = simple(6, 22, { n: 60, ax: { q: 60, a: 0, b: 6 } });
    const sets = [{ name: 'U', seismic: true, result: { elementForces: [forces(o, 1, 1)] } }] as unknown as DemandInput['sets'];
    holds(demand([o], { more: { sets, softStorey: () => ({ moment: 1.5, shear: 1 }) } }), swept([o], E, 1.5));
  });
});

describe('the stations of a beam', () => {
  const at = (c: ReturnType<typeof demand>) => [...new Set(c.stations!.map((s) => s.x))].sort((a, b) => a - b);
  const inBeam = (o: Member) => designStations(forces(o, 1, 1)).map((t) => t * o.L);
  afterEach(() => { vi.restoreAllMocks(); });

  it('are the critical ones, and no other, where the axial force is constant or the section has no flange', () => {
    const WEB = { id: 1, shape: 'rect', b: 0.25, h: 0.55 }, varying = simple(6, 22, { n: 60, ax: { q: 43, a: 0, b: 6 } });
    for (const n of [0, 80, -80, 80 * (1 + 1e-15)]) expect(at(demand([simple(6, 22, { n })])), `${n}`).toEqual(inBeam(simple(6, 22, { n })));
    expect(at(demand([varying], { section: WEB }))).toEqual(inBeam(varying));
    expect(at(demand([varying], { more: { centroidMoments: true } }))).toEqual(inBeam(varying));
    expect(at(demand([varying])).filter((x) => !inBeam(varying).includes(x)).map((x) => +x.toFixed(9))).toEqual([+(3 + (43 * E) / 22).toFixed(9)]);
  });

  it('take in the edges and the positions of the axial loads where the critical ones cannot be had', () => {
    vi.spyOn(stationForces, 'buildCriticalStations').mockImplementation(() => { throw new Error(DIAGRAM_EXTREMA_UNAVAILABLE); });
    for (const o of [simple(6, 22, { n: 50, push: { p: 400, at: 2.917 } }), simple(6, 22, { n: 50, ax: { q: -300, a: 1.013, b: 2.971 } })]) {
      const c = demand([o]);
      holds(c, swept([o]));
      for (const x of o.push ? [o.push.at] : [o.ax!.a, o.ax!.b]) expect(at(c)).toContain(x);
    }
  });
});
