/**
 * Loads of frames with end offsets, read from SAP2000 and ETABS and written back. Both measure them
 * from the joint; they were read as if measured from the face, so a load moved by the offset.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { readSap2000 } from '../csi/read';
import { writeS2k } from '../csi/write';
import { readEtabs } from '../etabs/read';
import { writeE2k } from '../etabs/write';
import { ALL_FIXED, emptyExchange, type ExchangeModel, type Vec3, type XLoad } from '../exchange';
import { fromJoint, rigidSpan, toJoint } from '../rigid-ends';

const real = (min: number, max: number) => fc.double({ min, max, noNaN: true });

/** A 6 m beam between two columns with 0.5 m of rigid end at I and 0.3 m at J. */
function portal(loads: XLoad[], offset: ExchangeModel['members'][number]['offset'] | null = { frame: 'local', i: [0.5, 0, 0], j: [-0.3, 0, 0] }): ExchangeModel {
  const x = emptyExchange('portal');
  x.nodes = [{ id: '1', x: 0, y: 0, z: 0 }, { id: '2', x: 0, y: 0, z: 3 }, { id: '3', x: 6, y: 0, z: 3 }, { id: '4', x: 6, y: 0, z: 0 }];
  x.materials = [{ id: 'C', name: 'C', kind: 'concrete', e: 30000, nu: 0.2, rho: 25, fc: 30 }];
  x.sections = [{ id: 'R', name: 'R', shape: { kind: 'rect', b: 0.3, h: 0.6 }, a: 0.18, iy: 0.3 * 0.6 ** 3 / 12, iz: 0.6 * 0.3 ** 3 / 12, j: 0.0037 }] as never;
  x.members = [{ id: 'C1', i: '1', j: '2', section: 'R', material: 'C' }, { id: 'B', i: '2', j: '3', section: 'R', material: 'C', ...(offset ? { offset } : {}) }, { id: 'C2', i: '4', j: '3', section: 'R', material: 'C' }] as never;
  x.supports = [{ node: '1', fixed: ALL_FIXED }, { node: '4', fixed: ALL_FIXED }] as never;
  x.loadCases = [{ id: 'L', name: 'L', type: 'L' }] as never;
  x.loads = loads;
  return x;
}
const uniform = (rest: object = {}): XLoad => ({ kind: 'memberLine', case: 'L', member: 'B', frame: 'global', q1: [0, 0, -10], q2: [0, 0, -10], ...rest });
const span = (x: ExchangeModel) => { const m = x.members.find((q) => q.id.startsWith('B'))!, at = (id: string) => { const n = x.nodes.find((q) => q.id === id)!; return [n.x, n.y, n.z] as Vec3; }; return rigidSpan(m, at(m.i), at(m.j)); };
/** Downward force and moment about joint I's y, by hand. */
function statics(loads: readonly XLoad[], from = 0.5, L = 5.2) {
  let F = 0, M = 0;
  for (const l of loads) {
    if (l.kind === 'nodal') { const x = l.f[2] !== 0 && l.node.startsWith('3') ? 6 : 0; F -= l.f[2]; M += -l.f[2] * x + l.m[1]; }
    if (l.kind === 'memberPoint') { F -= l.p[2]; M -= l.p[2] * (from + l.a); }
    if (l.kind === 'memberLine') { const a = l.a ?? 0, b = l.b ?? L, c = b - a; F -= (l.q1[2] + l.q2[2]) / 2 * c; M -= l.q1[2] * c / 2 * (from + a + c / 3) + l.q2[2] * c / 2 * (from + a + 2 * c / 3); }
  }
  return { F, M };
}

describe('loads of a frame with end offsets', () => {
  it('SAP2000 and ETABS: 10 kN/m over the whole frame is 60 kN about the middle of it', () => {
    const sent = portal([uniform()]);
    for (const text of [writeS2k({ ...sent, loads: [] }).text]) {
      const loaded = text.replace('END TABLE DATA', 'TABLE:  "FRAME LOADS - DISTRIBUTED"\n   Frame=B   LoadPat=L   CoordSys=GLOBAL   Type=Force   Dir=Gravity   DistType=RelDist   RelDistA=0   RelDistB=1   AbsDistA=0   AbsDistB=6   FOverLA=10   FOverLB=10\n \nEND TABLE DATA');
      expect(loaded).not.toBe(text);
      const { model } = readSap2000(loaded);
      const { F, M } = statics(model.loads);
      expect(F).toBeCloseTo(60, 9); expect(M).toBeCloseTo(180, 9);
      const on = model.loads.find((l) => l.kind === 'memberLine')!;
      expect(on).not.toHaveProperty('b');
      expect(model.loads.filter((l) => l.kind === 'nodal')).toHaveLength(2);
    }
  });

  it.each([['SAP2000', (x: ExchangeModel) => readSap2000(writeS2k(x).text).model], ['ETABS', (x: ExchangeModel) => readEtabs(writeE2k(x).text).model]] as const)('%s and back: each where it was', (_name, trip) => {
    for (const l of [uniform(), uniform({ a: 1, b: 4 }), uniform({ q1: [0, 0, 0], q2: [0, 0, -12], a: 0.2, b: 5.2 }), { kind: 'memberPoint', case: 'L', member: 'B', frame: 'global', p: [0, 0, -20], a: 1.7 } as XLoad]) {
      const sent = portal([l]), back = trip(sent), a = statics(sent.loads), b = statics(back.loads);
      expect(b.F).toBeCloseTo(a.F, 6); expect(b.M).toBeCloseTo(a.M, 5);
      expect(back.loads.filter((q) => q.kind === 'nodal')).toHaveLength(0);
    }
  });

  it('written from the joint and read from it, on any stretch: the same load', () => {
    fc.assert(fc.property(real(0, 1), real(0, 1), real(-20, 20), real(-20, 20), real(-0.5, 1.5), real(-0.5, 1.5), (s, e, p, q, ei, ej) => {
      const x = portal([], { frame: 'local', i: [Math.max(0, ei), 0, 0], j: [-Math.max(0, ej), 0, 0] }), r = span(x), L = 6 - Math.max(0, ei) - Math.max(0, ej);
      const a = Math.min(s, e) * L, b = Math.max(s, e) * L;
      fc.pre(b - a > 1e-3);
      const l = uniform({ q1: [0, 0, p], q2: [0, 0, q], a, b }) as Extract<XLoad, { kind: 'memberLine' }>, back = fromJoint(toJoint(l, r), r), from = Math.max(0, ei);
      const was = statics([l], from, L), is = statics(back, from, L);
      expect(Math.abs(is.F - was.F)).toBeLessThan(1e-3); expect(Math.abs(is.M - was.M)).toBeLessThan(5e-3);
    }), { numRuns: 200 });
  });

  it('a frame without them is read as it was', () => {
    const l = uniform({ a: 1, b: 4 }) as Extract<XLoad, { kind: 'memberLine' }>, x = portal([l], null);
    expect(span(x)).toBeNull();
    expect(fromJoint(l, null)[0]).toBe(l);
    expect(toJoint(l, null)).toBe(l);
  });
});
