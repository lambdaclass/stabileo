import { dyadicInteger, type Vector } from './accounting-math';
import type { ShellLoadSpec } from './shell-load-integration';

type Point = [bigint, bigint];
const side = (a: Point, b: Point, p: Point) =>
  (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
const opposite = (a: bigint, b: bigint) => (a < 0n && b > 0n) || (a > 0n && b < 0n);

function projectRings(rings: Vector[][], normal: Vector): Point[][] {
  const k = normal.findIndex(v => v !== 0);
  const i = (k + 1) % 3, j = (k + 2) % 3;
  const n = normal.map(dyadicInteger);
  const aligned = n[i] === 0n && n[j] === 0n;
  let bits = 0n;
  const projected = rings.map(ring => ring.map((p): Point => {
    const x = dyadicInteger(p[i]!), y = dyadicInteger(p[j]!);
    const z = aligned ? 0n : dyadicInteger(p[k]!);
    const u = aligned ? x : x * n[k]! - z * n[i]!;
    const v = aligned ? y : y * n[k]! - z * n[j]!;
    bits |= u | v;
    return [u, v];
  }));
  const scale = bits & -bits;
  return scale > 1n ? projected.map(ring => ring.map(([u, v]): Point => [u / scale, v / scale])) : projected;
}

export function shellProjectsToLine(shell: Vector[], normal: Vector): boolean {
  if (!normal.every(Number.isFinite) || normal.every(c => c === 0) || shell.some(p => !p.every(Number.isFinite))) return false;
  const points = projectRings([shell], normal)[0]!;
  const a = points[0]!;
  const b = points.find(p => p[0] !== a[0] || p[1] !== a[1]);
  return !!b && points.every(p => side(a, b, p) === 0n);
}

function containsMean(ring: Point[], points: Point[]): boolean {
  const count = BigInt(points.length);
  const [x, y] = points.reduce<Point>(([x, y], p) => [x + p[0], y + p[1]], [0n, 0n]);
  let inside = false;
  for (const [i, a] of ring.entries()) {
    const b = ring[(i + 1) % ring.length]!;
    const dy = b[1] - a[1];
    if ((count * a[1] > y) === (count * b[1] > y)) continue;
    const cross = (b[0] - a[0]) * (y - count * a[1]) - dy * (x - count * a[0]);
    if ((cross > 0n) === (dy > 0n)) inside = !inside;
  }
  return inside;
}

function shellInterior(shell: Point[]) {
  const sides = shell.map((a, i) => [a, shell[(i + 1) % shell.length]!] as const)
    .filter(([a, b]) => a[0] !== b[0] || a[1] !== b[1]);
  const turns = sides.flatMap(([a, b]) => shell.map(p => side(a, b, p)));
  if (turns.some(t => t !== 0n)) {
    const winding = turns.some(t => t > 0n) ? 1n : -1n;
    if (turns.some(t => t * winding < 0n)) return null;
    return {
      area: true, sample: shell,
      crosses: (p: Point, q: Point) => {
        if (sides.some(([a, b]) => side(a, b, p) * winding <= 0n && side(a, b, q) * winding <= 0n)) return false;
        const signs = shell.map(c => side(p, q, c));
        return signs.some(t => t > 0n) && signs.some(t => t < 0n);
      },
    };
  }
  if (!sides.length) return null;
  const axis = sides[0]![0][0] === sides[0]![1][0] ? 1 : 0;
  const a = shell.reduce((p, q) => p[axis] < q[axis] ? p : q);
  const b = shell.reduce((p, q) => p[axis] > q[axis] ? p : q);
  return {
    area: false, sample: [a, b],
    crosses: (p: Point, q: Point) => {
      const u = side(a, b, p), v = side(a, b, q);
      if (u === 0n && v === 0n) {
        const [low, high] = p[axis] < q[axis] ? [p[axis], q[axis]] : [q[axis], p[axis]];
        return high > a[axis] && low < b[axis] && low < high;
      }
      return (u === 0n || v === 0n || opposite(u, v)) && opposite(side(p, q, a), side(p, q, b));
    },
  };
}

export function shellRegionCoverage(shell: Vector[], region: NonNullable<ShellLoadSpec['region']>): 'whole' | 'empty' | 'unresolved' {
  const rings = [shell, region.points, ...(region.holes ?? [])];
  if (!region.normal.every(Number.isFinite) || region.normal.every(v => v === 0) ||
      rings.some(ring => ring.length < 3 || ring.some(point => !point.every(Number.isFinite)))) return 'unresolved';
  const [projected, outer, ...holes] = projectRings(rings, region.normal);
  const interior = shellInterior(projected!);
  if (!interior) return 'unresolved';
  const relation = (ring: Point[]) => {
    if (ring.some((p, i) => interior.crosses(p, ring[(i + 1) % ring.length]!))) return 'unresolved';
    return containsMean(ring, interior.sample) ? 'inside' : 'outside';
  };
  const outline = relation(outer!);
  if (outline === 'outside') return 'empty';
  const openings = holes.map(relation);
  if (openings.includes('inside')) return 'empty';
  return interior.area && outline === 'inside' && openings.every(h => h === 'outside') ? 'whole' : 'unresolved';
}
