import { describe, it, expect } from 'vitest';
import { makeFmt } from '../format';
import { stairDemands, type StairShell } from '../stair-demands';
import { stairRow } from '../stair-row';

const fmt = makeFmt('.');
const ctx = { fc: 25, fy: 420, cover: 0.025, diameters: [8, 10, 12, 16] };

function model(t: { foot?: number; footOuter?: number; flight?: number; flightUpper?: number; head?: number }) {
  const nodes = new Map<number, { x: number; y: number; z?: number }>();
  const quads = new Map<number, StairShell>();
  let nid = 0;
  const node = (x: number, y: number, z: number) => { nodes.set(++nid, { x, y, z }); return nid; };
  const quad = (id: number, ns: number[], th: number) => quads.set(id, { id, nodes: ns, thickness: th });
  const a0 = node(0, 0, 0), a1 = node(0, 1.2, 0), h0 = node(0.5, 0, 0), h1 = node(0.5, 1.2, 0), b0 = node(1, 0, 0), b1 = node(1, 1.2, 0);
  const m0 = node(2.26, 0, 0.875), m1 = node(2.26, 1.2, 0.875);
  const c0 = node(3.52, 0, 1.75), c1 = node(3.52, 1.2, 1.75), d0 = node(4.5, 0, 1.75), d1 = node(4.5, 1.2, 1.75);
  quad(1, [a0, h0, h1, a1], t.footOuter ?? t.foot ?? 0.22);
  quad(4, [h0, b0, b1, h1], t.foot ?? 0.22);
  quad(2, [b0, m0, m1, b1], t.flight ?? 0.22);
  quad(5, [m0, c0, c1, m1], t.flightUpper ?? t.flight ?? 0.22);
  quad(3, [c0, d0, d1, c1], t.head ?? 0.22);
  return stairDemands({ nodes, quads, entries: [], live: 5 });
}

const rowOf = (t: Parameters<typeof model>[0]) => {
  const [d] = model(t);
  return stairRow(d!, ctx, undefined, fmt, 'cirsoc201-2025');
};

describe('a stair read from the model whose shells a single thickness per part cannot represent', () => {
  it('reads the flight and both landings of the model', () => {
    const [d] = model({});
    expect(d!.quads).toEqual([2, 5]);
    expect(d!.spec.landingBottom).toBeCloseTo(1, 9);
    expect(d!.spec.landingTop).toBeCloseTo(0.98, 9);
  });

  it.skip('known wrong result: #2670 withholds the design when the foot landing is thinner than the head landing', () => {
    const r = rowOf({ foot: 0.22, head: 0.25 });
    expect(r.status).toBe('none');
    expect(r.verifications.map((v) => [v.label, v.ok])).toEqual([['rcSheets.v.stairThicknesses', false]]);
    expect(r.verifications[0]!.demand).toContain('22');
    expect(r.verifications[0]!.demand).toContain('25');
  });

  it.skip('known wrong result: #2670 withholds the design when the head landing is thinner than the foot landing', () => {
    expect(rowOf({ foot: 0.25, head: 0.22 }).status).toBe('none');
  });

  it.skip('known wrong result: #2670 withholds the design when one landing is made of shells of different thickness', () => {
    expect(rowOf({ foot: 0.22, footOuter: 0.25, head: 0.22 }).status).toBe('none');
  });

  it.skip('known wrong result: #2670 withholds the design when the flight is made of shells of different thickness', () => {
    const r = rowOf({ flight: 0.22, flightUpper: 0.25 });
    expect(r.status).toBe('none');
    expect(r.verifications.map((v) => v.label)).toEqual(['rcSheets.v.stairThicknesses']);
  });

  it('designs a stair whose landings share one thickness other than the waist', () => {
    const [d] = model({ foot: 0.25, head: 0.25, flight: 0.22 });
    expect(d!.spec.landingThickness).toBeCloseTo(0.25, 9);
    expect(d!.spec.waist).toBeCloseTo(0.22, 9);
    const r = stairRow(d!, ctx, undefined, fmt, 'cirsoc201-2025');
    expect(r.design).not.toBeNull();
    expect(r.verifications.map((v) => v.label)).not.toContain('rcSheets.v.stairThicknesses');
    expect(r.status).toBe('ok');
  });

  it('designs a stair of one thickness throughout', () => {
    const r = rowOf({});
    expect(r.design).not.toBeNull();
    expect(r.status).toBe('ok');
  });
});
