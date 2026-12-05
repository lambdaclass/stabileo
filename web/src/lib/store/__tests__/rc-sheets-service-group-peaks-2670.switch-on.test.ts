import { it, expect } from 'vitest';
import { beamService } from '../rc-sheets-service';
import type { ServiceSpan } from '../../rc-sheets/deflection';

const L = 8, w = 10, P = 10, a = 6.5, b = L - a;
const xs = [...Array.from({ length: 161 }, (_, i) => i * 0.05), a].sort((p, q) => p - q);
const env = (m: (x: number) => number) => ({ env: xs.map((x) => ({ x, pos: Math.max(0, m(x)), neg: Math.max(0, -m(x)) })) });
const dead = env((x) => w * x * (L - x) / 2);
const uniformLive = env((x) => 0.5 * w * x * (L - x) / 2);
const pointLive = env((x) => (x <= a ? P * b * x / L : P * a * (L - x) / L));
const sets = { results: {}, names: { dead: 'D', live: 'L', roof: '' } };
const span = (live: object) => beamService({ length: L } as never, { dead, live } as never, sets as never)!;
const readings = (s: ServiceSpan) => s.alternatives ?? [s];

it('reads a live load at its own largest deflection, not only where the total sags most', () => {
  const x = Math.sqrt((L * L - b * b) / 3);
  const own = P * b * x * (L * L - b * b - x * x) / (6 * L);
  const live = readings(span(pointLive)).map((s) => s.live.k);
  expect(Math.max(...live)).toBeCloseTo(own, 3);
  expect(Math.min(...live)).toBeLessThan(own - 0.5);
});

it('keeps the moment of every reading where the total moment peaks', () => {
  const all = readings(span(pointLive));
  expect(new Set(all.map((s) => s.live.m)).size).toBe(1);
  expect(new Set(all.map((s) => s.dead.m)).size).toBe(1);
});

it('reads a span whose loads all peak at midspan once', () => {
  const s = span(uniformLive);
  expect(s.alternatives).toBeUndefined();
  expect(s.live.k).toBeCloseTo(5 * 0.5 * w * L ** 4 / 384, 0);
});

it('reads no span whose solved live group has no moment along it, rather than a live load of zero', () => {
  const solved = { results: { dead: {}, live: {} }, names: { dead: 'D', live: 'L', roof: '' } };
  expect(beamService({ length: L } as never, { dead, live: { env: [] } } as never, solved as never)).toBeNull();
  expect(beamService({ length: L } as never, { dead, live: uniformLive } as never, solved as never)!.live.k).toBeCloseTo(5 * 0.5 * w * L ** 4 / 384, 0);
});
