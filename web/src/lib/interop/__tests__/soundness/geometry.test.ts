import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { buildFrame, pieceAt, splitAlong, type RawLine } from '../../frame-builder';
import { rollFor, stabileoAxes, tidyAngle, unit, sub, dot, norm, cross } from '../../axes';
import type { Vec3 } from '../../exchange';

const grid = fc.tuple(fc.integer({ min: 0, max: 4 }), fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 2 })).map(([x, y, z]) => [x * 1.5, y * 2, z * 3] as Vec3);
const jitter = (p: Vec3, e: [number, number, number]): Vec3 => [p[0] + e[0], p[1] + e[1], p[2] + e[2]];
const small = fc.double({ min: -3e-4, max: 3e-4, noNaN: true });
const lines = fc.array(fc.tuple(grid, grid, fc.tuple(small, small, small), fc.tuple(small, small, small)), { minLength: 1, maxLength: 14 })
  .map((ls) => ls.filter(([a, b]) => norm(sub(a, b)) > 1).map(([a, b, ea, eb], k): RawLine => ({ id: `L${k}`, start: jitter(a, ea), end: jitter(b, eb) })))
  .filter((ls) => ls.length > 0);

describe('the analytical frame of any set of lines', () => {
  it('cuts each line into consecutive pieces that cover it exactly, end to end', () => {
    fc.assert(fc.property(lines, (ls) => {
      const f = buildFrame(ls, [], 1e-3);
      const at = new Map(f.nodes.map((n) => [n.id, [n.x, n.y, n.z] as Vec3]));
      for (const l of ls) {
        const ps = f.pieces.get(l.id)!;
        const len = norm(sub(l.end, l.start));
        expect(ps.length).toBeGreaterThan(0);
        expect(ps[0]!.from).toBeCloseTo(0, 9);
        expect(ps[ps.length - 1]!.to).toBeCloseTo(len, 9);
        for (let k = 0; k < ps.length; k++) {
          const p = ps[k]!;
          expect(p.to - p.from).toBeGreaterThan(1e-3);
          if (k) { expect(p.i).toBe(ps[k - 1]!.j); expect(p.from).toBeCloseTo(ps[k - 1]!.to, 9); }
          expect(norm(sub(at.get(p.i)!, l.start)) - p.from).toBeLessThan(2e-3);
        }
        expect(new Set(ps.map((p) => p.id)).size).toBe(ps.length);
      }
    }), { numRuns: 500 });
  }, 120_000);

  it('leaves no node inside a piece, and no two nodes closer than the tolerance', () => {
    fc.assert(fc.property(lines, (ls) => {
      const f = buildFrame(ls, [], 1e-3);
      const at = new Map(f.nodes.map((n) => [n.id, [n.x, n.y, n.z] as Vec3]));
      for (let a = 0; a < f.nodes.length; a++) for (let b = a + 1; b < f.nodes.length; b++) {
        const p = f.nodes[a]!, q = f.nodes[b]!;
        expect(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)).toBeGreaterThan(1e-3);
      }
      for (const ps of f.pieces.values()) for (const p of ps) {
        const a = at.get(p.i)!, b = at.get(p.j)!, d = sub(b, a), len = norm(d), u: Vec3 = [d[0] / len, d[1] / len, d[2] / len];
        for (const n of f.nodes) {
          const w = sub([n.x, n.y, n.z], a), t = dot(w, u);
          if (t <= 2e-3 || t >= len - 2e-3) continue;
          expect(norm(sub(w, [u[0] * t, u[1] * t, u[2] * t]))).toBeGreaterThan(1e-3 / 2);
        }
      }
    }), { numRuns: 500 });
  }, 120_000);

  it('merges points closer than the tolerance into one node, keeping the name it was given', () => {
    fc.assert(fc.property(grid, fc.tuple(small, small, small), (p, e) => {
      const q = jitter(p, e);
      const f = buildFrame([{ id: 'a', start: p, end: [p[0] + 5, p[1], p[2]] }, { id: 'b', start: q, end: [p[0], p[1] + 5, p[2]] }], [{ id: 'named', at: p }], 1e-3);
      expect(f.pieces.get('a')![0]!.i).toBe('named');
      expect(f.pieces.get('b')![0]!.i).toBe('named');
    }), { numRuns: 300 });
  }, 120_000);

  it('splits a line load over the pieces without losing or adding load, and continuously', () => {
    const cuts = fc.uniqueArray(fc.double({ min: 0.05, max: 0.95, noNaN: true }), { maxLength: 6 }).map((c) => [...c].sort((a, b) => a - b));
    fc.assert(fc.property(cuts, fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }),
      fc.tuple(fc.double({ min: -50, max: 50, noNaN: true }), fc.double({ min: -50, max: 50, noNaN: true })), (cs, u, v, [q1, q2]) => {
        const L = 10, stops = [0, ...cs.map((c) => c * L), L];
        const pieces = stops.slice(0, -1).map((s, k) => ({ id: `p${k}`, i: `n${k}`, j: `n${k + 1}`, from: s, to: stops[k + 1]! })).filter((p) => p.to - p.from > 1e-9);
        const a = Math.min(u, v) * L, b = Math.max(u, v) * L;
        const parts = splitAlong(pieces, a, b, [q1, 0, 0], [q2, 0, 0]);
        const total = parts.reduce((s, p) => s + ((p.q1[0] + p.q2[0]) / 2) * (p.b - p.a), 0);
        expect(total).toBeCloseTo(((q1 + q2) / 2) * (b - a), 6);
        for (let k = 1; k < parts.length; k++) expect(parts[k]!.q1[0]).toBeCloseTo(parts[k - 1]!.q2[0], 9);
        for (const p of parts) { expect(p.a).toBeGreaterThanOrEqual(-1e-12); expect(p.b).toBeLessThanOrEqual(p.piece.to - p.piece.from + 1e-9); }
      }), { numRuns: 1000 });
  }, 120_000);

  it('finds the piece and the distance along it of any point of a cut line', () => {
    fc.assert(fc.property(fc.uniqueArray(fc.double({ min: 0.5, max: 9.5, noNaN: true }), { maxLength: 5 }), fc.double({ min: 0, max: 10, noNaN: true }), (cs, s) => {
      const stops = [0, ...[...cs].sort((a, b) => a - b), 10];
      const pieces = stops.slice(0, -1).map((x, k) => ({ id: `p${k}`, i: '', j: '', from: x, to: stops[k + 1]! })).filter((p) => p.to > p.from);
      const hit = pieceAt(pieces, s)!;
      expect(hit.piece.from + hit.a).toBeCloseTo(s, 9);
      expect(hit.a).toBeGreaterThanOrEqual(0);
      expect(hit.a).toBeLessThanOrEqual(hit.piece.to - hit.piece.from + 1e-9);
    }), { numRuns: 1000 });
  }, 120_000);
});

const direction = fc.oneof(
  fc.tuple(fc.double({ min: -1, max: 1, noNaN: true }), fc.double({ min: -1, max: 1, noNaN: true }), fc.double({ min: -1, max: 1, noNaN: true })),
  fc.constantFrom<[number, number, number]>([0, 0, 1], [0, 0, -1], [1, 0, 0], [0, 1, 0], [1e-5, 0, 1], [0, 1e-4, -1]),
).filter((v) => norm(v) > 1e-3).map((v) => unit(v));

describe('local axes and rolls', () => {
  it('reads back any roll from the axes it gives, for any direction, vertical ones included', () => {
    fc.assert(fc.property(direction, fc.double({ min: -179.999, max: 180, noNaN: true }), (ex, roll) => {
      const { ey, ez } = stabileoAxes(ex, roll);
      expect(Math.abs(tidyAngle(rollFor(ex, ey) - roll))).toBeLessThan(1e-6);
      expect(Math.abs(dot(ey, ex))).toBeLessThan(1e-9);
      expect(Math.abs(dot(ez, ex))).toBeLessThan(1e-9);
      expect(norm(sub(cross(ez, ex), ey))).toBeLessThan(1e-9);
    }), { numRuns: 2000 });
  }, 120_000);

  it('does not care about the length of the y it is given', () => {
    fc.assert(fc.property(direction, fc.double({ min: -179, max: 180, noNaN: true }), fc.double({ min: 1e-3, max: 1e3, noNaN: true }), (ex, roll, k) => {
      const { ey } = stabileoAxes(ex, roll);
      expect(Math.abs(tidyAngle(rollFor(ex, [ey[0] * k, ey[1] * k, ey[2] * k]) - roll))).toBeLessThan(1e-6);
    }), { numRuns: 1000 });
  }, 120_000);
});
