/** The local triad of any member, whatever its direction, length, roll and hand, and what goes to it and comes back. */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { computeLocalAxes3D, type LocalAxes3D } from '../../engine/local-axes-3d';
import { allChoices, makeFrame, toModel, toUser } from '../frame';
import { quantityTransform } from '../quantity-transform';

type V = [number, number, number];
type M = [V, V, V];
const RUNS = { seed: 20261230, numRuns: 2000 };
const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross = (a: readonly number[], b: readonly number[]): V => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const num = (min: number, max: number) => fc.double({ min, max, noNaN: true, noDefaultInfinity: true });

/** Any direction, with the vertical, the nearly vertical on both sides of the switch of reference, and the horizontal well represented. */
const direction = fc.oneof(
  fc.tuple(num(-1, 1), num(-1, 1), num(-1, 1)).filter((v) => Math.hypot(...v) > 1e-3),
  fc.tuple(num(0, 2 * Math.PI), num(0, 0.06), fc.constantFrom(1, -1)).map(([t, tilt, s]) => [Math.sin(tilt) * Math.cos(t), Math.sin(tilt) * Math.sin(t), s * Math.cos(tilt)] as V),
  num(0, 2 * Math.PI).map((t) => [Math.cos(t), Math.sin(t), 0] as V),
  fc.constantFrom<V>([1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]),
);
const member = fc.record({
  at: fc.tuple(num(-200, 200), num(-200, 200), num(-200, 200)), dir: direction,
  length: fc.oneof(num(0.001, 0.05), num(0.05, 60)), roll: fc.oneof(fc.constant(0), num(-720, 720)), left: fc.boolean(),
});
type Member = typeof member extends fc.Arbitrary<infer T> ? T : never;
const axesOf = (m: Member, over: Partial<{ roll: number; left: boolean; localY: V }> = {}): LocalAxes3D => {
  const n = Math.hypot(...m.dir), j = m.at.map((c, k) => c + (m.dir[k]! / n) * m.length) as V, y = over.localY;
  return computeLocalAxes3D({ id: 1, x: m.at[0], y: m.at[1], z: m.at[2] }, { id: 2, x: j[0], y: j[1], z: j[2] },
    y && { x: y[0], y: y[1], z: y[2] }, over.roll ?? m.roll, over.left ?? m.left);
};
/** Coordinates are rounded where they stand: the direction of a short member far from the origin is known to this. */
const eps = (m: Member) => 1e-13 + (8 * Number.EPSILON * Math.max(1, ...m.at.map(Math.abs))) / m.length;

describe('the triad of a member', () => {
  it('is orthonormal, along I to J, and of the hand asked for', () => {
    fc.assert(fc.property(member, (m) => {
      const { ex, ey, ez, L } = axesOf(m), e = eps(m), n = Math.hypot(...m.dir);
      for (const [a, b, want] of [[ex, ex, 1], [ey, ey, 1], [ez, ez, 1], [ex, ey, 0], [ey, ez, 0], [ez, ex, 0]] as const) expect(Math.abs(dot(a, b) - want)).toBeLessThan(1e-13);
      expect(Math.abs(dot(cross(ex, ey), ez) - (m.left ? -1 : 1))).toBeLessThan(1e-13);
      expect(Math.abs(L / m.length - 1)).toBeLessThan(e);
      m.dir.forEach((c, k) => expect(Math.abs(ex[k]! - c / n)).toBeLessThan(e));
    }), RUNS);
  });

  it('stands its z as high as it can go, and along X on a vertical member', () => {
    fc.assert(fc.property(member, (m) => {
      const { ex, ez } = axesOf(m, { roll: 0 });
      if (Math.abs(ex[2]) > 0.999) expect(ez[0]).toBeGreaterThan(0.99);
      else expect(Math.abs(ez[2] - Math.sqrt(1 - ex[2] ** 2))).toBeLessThan(1e-11);
    }), RUNS);
  });

  it('turns by its roll about its own axis, y towards z, and a full turn changes nothing', () => {
    fc.assert(fc.property(member, (m) => {
      const flat = axesOf(m, { roll: 0, left: false }), rolled = axesOf(m, { left: false });
      const t = Math.abs(m.roll) > 1e-10 ? (m.roll * Math.PI) / 180 : 0;
      expect(rolled.ex).toEqual(flat.ex);
      for (let k = 0; k < 3; k++) {
        expect(Math.abs(rolled.ey[k]! - (Math.cos(t) * flat.ey[k]! + Math.sin(t) * flat.ez[k]!))).toBeLessThan(1e-13);
        expect(Math.abs(rolled.ez[k]! - (Math.cos(t) * flat.ez[k]! - Math.sin(t) * flat.ey[k]!))).toBeLessThan(1e-13);
        expect(Math.abs(axesOf(m, { roll: m.roll + 360, left: false }).ey[k]! - rolled.ey[k]!)).toBeLessThan(1e-11);
      }
    }), RUNS);
  });

  it('is found again from its own y, and reversing the member with y kept turns x and z round', () => {
    fc.assert(fc.property(member, (m) => {
      const a = axesOf(m, { left: false }), again = axesOf(m, { roll: 0, left: false, localY: a.ey });
      const back = axesOf({ ...m, dir: m.dir.map((c) => -c) as V }, { roll: 0, left: false, localY: a.ey }), e = 4 * eps(m);
      for (let k = 0; k < 3; k++) {
        expect(Math.abs(again.ey[k]! - a.ey[k]!)).toBeLessThan(e);
        expect(Math.abs(again.ez[k]! - a.ez[k]!)).toBeLessThan(e);
        expect(Math.abs(back.ex[k]! + a.ex[k]!)).toBeLessThan(e);
        expect(Math.abs(back.ey[k]! - a.ey[k]!)).toBeLessThan(e);
        expect(Math.abs(back.ez[k]! + a.ez[k]!)).toBeLessThan(e);
      }
    }), RUNS);
  });
});

const rows = (a: LocalAxes3D): M => [a.ex, a.ey, a.ez];
const times = (A: M, B: M): M => A.map((r) => [0, 1, 2].map((k) => r[0] * B[0][k]! + r[1] * B[1][k]! + r[2] * B[2][k]!)) as M;
const turned = (A: M): M => [0, 1, 2].map((k) => A.map((r) => r[k]!)) as M;
const on = (A: M, v: V): V => A.map((r) => dot(r, v)) as V;
const trace = (A: M) => A[0][0] + A[1][1] + A[2][2];

describe('global to local and back', () => {
  const vector = fc.tuple(num(-1e4, 1e4), num(-1e4, 1e4), num(-1e4, 1e4));
  it('returns every force and moment, keeping its size, the work it does and, turned by its hand, its cross products', () => {
    fc.assert(fc.property(member, vector, vector, (m, f, d) => {
      const R = rows(axesOf(m)), size = Math.hypot(...f) * Math.hypot(...d) + 1e-9, lf = on(R, f), ld = on(R, d);
      on(turned(R), lf).forEach((c, k) => expect(Math.abs(c - f[k]!)).toBeLessThan(1e-12 * (Math.hypot(...f) + 1)));
      expect(Math.abs(dot(lf, ld) - dot(f, d))).toBeLessThan(1e-12 * size);
      const hand = m.left ? -1 : 1, moment = on(R, cross(d, f));
      cross(ld, lf).forEach((c, k) => expect(Math.abs(hand * c - moment[k]!)).toBeLessThan(1e-12 * size));
    }), RUNS);
  });

  it('returns every stress and stiffness, with the same invariants', () => {
    fc.assert(fc.property(member, fc.tuple(vector, vector), (m, [n, s]) => {
      const R = rows(axesOf(m)), S: M = [[n[0], s[0], s[1]], [s[0], n[1], s[2]], [s[1], s[2], n[2]]], size = Math.hypot(...n, ...s) + 1e-9;
      const L = times(times(R, S), turned(R)), back = times(times(turned(R), L), R);
      back.forEach((r, i) => r.forEach((c, k) => expect(Math.abs(c - S[i]![k]!)).toBeLessThan(1e-12 * size)));
      expect(Math.abs(trace(L) - trace(S))).toBeLessThan(1e-12 * size);
      expect(Math.abs(trace(times(L, L)) - trace(times(S, S)))).toBeLessThan(1e-12 * size * size);
    }), RUNS);
  });

  it('through each of the global axes a project can choose gives back the very same numbers', () => {
    const choices = allChoices();
    expect(choices).toHaveLength(48);
    fc.assert(fc.property(fc.constantFrom(...choices), vector, vector, (c, a, b) => {
      const f = makeFrame(c), ua = toUser(f, a), ub = toUser(f, b);
      expect(toModel(f, ua).map((x) => x + 0)).toEqual(a.map((x) => x + 0));
      expect([...ua].map(Math.abs).sort()).toEqual([...a].map(Math.abs).sort());
      expect(f.det).toBe(c.hand === 'right' ? 1 : -1);
      const turn = toUser(f, cross(a, b)), own = cross(ua, ub), size = Math.hypot(...a) * Math.hypot(...b) + 1e-9;
      own.forEach((x, k) => expect(Math.abs(x - f.det * turn[k]!)).toBeLessThan(1e-12 * size));
    }), RUNS);
  });

  it('component by component as in the whole vector, for a force, a moment and a magnitude', () => {
    fc.assert(fc.property(fc.constantFrom(...allChoices()), vector, fc.constantFrom('toUser' as const, 'toModel' as const), fc.constantFrom('vector' as const, 'pseudovector' as const, 'magnitude' as const), (c, v, way, kind) => {
      const t = quantityTransform(makeFrame(c), way), out = [NaN, NaN, NaN];
      v.forEach((x, k) => { const at = t.component(k, x, kind); out[at.index] = at.value; });
      expect(out).toEqual(t.triple({ kind, values: v }).map((x) => x + 0));
    }), RUNS);
  });
});
