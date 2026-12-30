import { describe, expect, it } from 'vitest';
import { computeLocalAxes3D } from '../../local-axes-3d';
import { extractGoverningDemands, type ElementStationResult, type StationForces } from '../../station-design-forces';
import { liesOnItsSide, standDemands, standingOf, standStations } from '../standing-beams';

type V = [number, number, number];
const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const axes = (roll: number, to: V) => computeLocalAxes3D({ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: to[0], y: to[1], z: to[2] }, undefined, roll);
const force = (k: number): StationForces => ({ t: k / 4, x: k, n: 3 - k, vy: 7 - 2 * k, vz: 11 - 5 * k, my: -40 + 23 * k, mz: 9 - 6 * k, torsion: 1.5 * k });
const stations = (): ElementStationResult => ({ elementId: 1, length: 4, stationTs: [0, 0.25, 0.5, 0.75, 1],
  comboResults: [{ comboId: 1, comboName: 'U1', stations: [0, 1, 2, 3, 4].map(force) }, { comboId: 2, comboName: 'U2', stations: [0, 1, 2, 3, 4].map((k) => ({ ...force(k), my: 12 - 9 * k, vy: -3 * k })) }] } as never);
/** The pull the two moments put on a point of the section, with unit inertias: +My pulls the side of −z and +Mz that of +y. */
const pull = (f: StationForces, y: readonly number[], z: readonly number[], p: V) => f.mz * dot(p, y) - f.my * dot(p, z);

const DIRECTIONS: V[] = [[4, 0, 0], [-4, 0, 0], [0, 4, 0], [2, -3, 0], [3, 1, 1.5]];
const ROLLS = [0, 30, 44, 46, 90, 134, 136, 180, 215, 270, 330, -90];

describe('a beam read as it stands', () => {
  it.each(DIRECTIONS)('towards %d, %d, %d has z up and is pulled underneath by positive moments, at any roll', (...to) => {
    for (const roll of ROLLS) {
      const ax = axes(roll, to), s = standingOf(ax), what = `roll ${roll}`;
      const up = axes(0, to).ez, c = [1, 0, -1, 0][s.quarters]!, n = [0, 1, 0, -1][s.quarters]!;
      const y = ax.ey.map((v, i) => c * v - n * ax.ez[i]!), z = ax.ey.map((v, i) => n * v + c * ax.ez[i]!);
      expect(dot(z, up), what).toBeGreaterThan(Math.SQRT1_2 - 1e-3);
      expect(liesOnItsSide(s), what).toBe(Math.abs(dot(ax.ey, up)) > Math.abs(dot(ax.ez, up)) + 1e-6);
      expect(s.my, what).toBe(1);
      const own = stations(), turned = standStations(own, s), under = up.map((v) => -v) as V;
      own.comboResults.forEach((r, i) => r.stations.forEach((f, j) => {
        const g = turned.comboResults[i]!.stations[j]!;
        for (const p of [under, [0.3, -0.2, 0.5], [0, 1, 0]] as V[]) {
          const free: V = p.map((v, k) => v - dot(p, ax.ex) * ax.ex[k]!) as V;
          expect(pull({ ...g, my: s.my * g.my, mz: s.mz * g.mz }, y, z, free), what).toBeCloseTo(pull(f, ax.ey, ax.ez, free), 9);
        }
        expect(pull({ ...g, my: 1, mz: 0 }, y.map((v) => s.mz * v), z.map((v) => s.my * v), under), what).toBeGreaterThan(0);
        expect(pull({ ...g, my: 0, mz: 1 }, y.map((v) => s.mz * v), z.map((v) => s.my * v), under), what).toBeGreaterThan(-1e-9);
        expect([g.n, g.torsion, g.t, g.x]).toEqual([f.n, f.torsion, f.t, f.x]);
        expect(Math.hypot(g.vy, g.vz)).toBeCloseTo(Math.hypot(f.vy, f.vz), 9);
      }));
    }
  });

  it('has the governing demands its own stations give', () => {
    for (const to of DIRECTIONS) for (const roll of ROLLS) {
      const s = standingOf(axes(roll, to)), own = stations();
      const key = (d: ReturnType<typeof extractGoverningDemands>) => d.demands.map((g) => [g.category, +g.value.toFixed(9), +g.absValue.toFixed(9), g.comboId, g.stationT, JSON.stringify(g.forces)]).sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1));
      expect(key(standDemands(extractGoverningDemands(own), s)), `roll ${roll}`).toEqual(key(extractGoverningDemands(standStations(own, s))));
    }
  });

  it('keeps one drawn upright as it is', () => {
    const own = stations(), s = standingOf(axes(0, [4, 0, 0]));
    expect(standStations(own, s)).toBe(own);
    expect(standingOf(axes(90, [4, 0, 0]), false).quarters).toBe(0);
  });
});
