/**
 * Axial tension over 0,33·√f'c·Ag brings the threshold torsion to zero (CIRSOC 201-25 and
 * ACI 318-19, Table 22.7.4.1(a)), so any torsion at all asks for its minimum steel. What the
 * solution's rounding leaves in such a combination is not torsion.
 */
import { describe, it, expect } from 'vitest';
import { beamDemands } from '../demands';
import { beamRow } from '../beam-row';
import { bctx, fmt } from './fixtures/pulled-line';

type Action = { torsion: number; load?: number; pull?: number };
const beamOf = (actions: Action[]) => {
  const ef = ({ torsion, load = 1, pull = 300 }: Action) => ({ elementId: 1, length: 5, nStart: pull * load, nEnd: pull * load, vyStart: 40 * load, vyEnd: -40 * load, vzStart: 0, vzEnd: 0, mxStart: torsion, mxEnd: torsion, myStart: 0, myEnd: 0, mzStart: 0, mzEnd: 0, hingeStart: false, hingeEnd: false, qYI: -16 * load, qYJ: -16 * load, distributedLoadsY: [{ qI: -16 * load, qJ: -16 * load, a: 0, b: 5 }], pointLoadsY: [], qZI: 0, qZJ: 0, distributedLoadsZ: [], pointLoadsZ: [] });
  const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: 5, y: 0, z: 3 }]]);
  return beamDemands({
    nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }]]), sections: new Map([[1, { id: 1, b: 0.25, h: 0.5 }]]), supportNodes: new Set([1, 2]), shells: { nodes },
    groups: [{ id: 1, name: 'V1', kind: 'beam', elements: [1], quads: [], plates: [] }], sets: actions.map((a, k) => ({ name: `U${k + 1}`, result: { elementForces: [ef(a)] } })),
  } as never)[0]!;
};
const pulledBeam = (torsion: number, load = 1) => beamOf([{ torsion, load }]);
const torsions = (torsion: number, load = 1) => {
  const d = pulledBeam(torsion, load);
  return [d.tu.value, ...d.env!.map((e) => e.t!), ...d.combos.flatMap((k) => [k.t, ...k.stations!.map((p) => p.t)])];
};

describe('a beam pulled past the tension that leaves no threshold torsion', () => {
  it.each([5e-13, -3e-9])('reads %s kN·m, the rounding of the solution, as no torsion and asks no steel for it', (torsion) => {
    expect(pulledBeam(torsion).combos[0]!.stations![0]!.n).toBeCloseTo(-300, 6);
    expect(new Set(torsions(torsion))).toEqual(new Set([0]));
    const row = beamRow(pulledBeam(torsion), bctx as never, undefined, fmt);
    expect(row.req.torsionNeglected).toBe(true);
    expect(row.req.al).toBe(0);
  });

  it.each([-0.01, 1e-5])('keeps %s kN·m, small but the beam\'s own, and its minimum steel', (torsion) => {
    expect(Math.min(...torsions(torsion))).toBeCloseTo(Math.abs(torsion), 12);
    const row = beamRow(pulledBeam(torsion), bctx as never, undefined, fmt);
    expect(row.req.torsionNeglected).toBe(false);
    expect(row.req.al).toBeGreaterThan(1);
  });

  it('tells them apart by what the span carries, not by their size', () => {
    expect(Math.max(...torsions(1e-8, 1))).toBe(0);
    expect(Math.min(...torsions(1e-8, 1e-3))).toBeCloseTo(1e-8, 18);
  });

  // Table 22.7.4.1(a), unloaded: 0,75·0,083·√30·125000²/1500 = 3,55 kN·m.
  it('keeps the steel another combination asks for a torsion over the threshold', () => {
    const noise = { torsion: 5e-13 }, twisted = { torsion: 8, pull: 0 };
    const both = beamRow(beamOf([noise, twisted]), bctx as never, undefined, fmt), alone = beamRow(beamOf([twisted]), bctx as never, undefined, fmt);
    expect(both.req.torsionNeglected).toBe(false);
    expect(both.req.al).toBeCloseTo(alone.req.al, 6);
    expect(both.req.al).toBeGreaterThan(1);
    expect(both.verifications.find((v) => v.label === 'rcSheets.v.everyCombo')!.ok).toBe(true);
  });

  it('asks none for a torsion under the threshold of its own combination', () => {
    const row = beamRow(beamOf([{ torsion: 5e-13 }, { torsion: 3.4, pull: 0 }]), bctx as never, undefined, fmt);
    expect(row.req.torsionNeglected).toBe(true);
    expect(beamRow(beamOf([{ torsion: 5e-13 }, { torsion: 3.7, pull: 0 }]), bctx as never, undefined, fmt).req.torsionNeglected).toBe(false);
  });
});
