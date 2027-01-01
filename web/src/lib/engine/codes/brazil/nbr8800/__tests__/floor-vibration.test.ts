import { describe, expect, it } from 'vitest';
import { assessFloor, dampingOf, floorModes, slabInertia, uncrackedInertia, walkingResponse, type FloorBay } from '../floor-vibration';

const bay: FloorBay = { mass: 400, Lb: 9, b: 3, Ib: 6e-4, Is: 1.4e-5, spacings: 3, Ip: 1.6e-3, np: 4, nb: 3, use: 'office', ceiling: true, partitions: false, openPlan: false };
const EI = (I: number) => 2e11 * I, q = 400 * 9.81;

describe('NBR 8800:2024 Annex I', () => {
  it('mode A: the secondary beam simply supported and the slab fixed on it', () => {
    const [a] = floorModes(bay), beam = 5 * q * 3 * 9 ** 4 / (384 * EI(6e-4)), slab = q * 3 ** 4 / (384 * EI(1.4e-5));
    expect(a!.delta).toBeCloseTo(beam + slab, 9);
    expect(a!.f0).toBeCloseTo(18 / Math.sqrt((beam + slab) * 1000), 9);
    expect(a!.mass).toBeCloseTo(0.5 * 400 * 9 * 2 * 9 * (1.4e-5 * 3 / 6e-4) ** 0.25, 6);
  });

  it.each([[2, (P: number, L: number) => P * L ** 3 / 48], [3, (P: number, L: number) => 23 * P * L ** 3 / 648], [4, (P: number, L: number) => 5 * P / (L / 4) * L ** 4 / 384], [6, (P: number, L: number) => 5 * P / (L / 6) * L ** 4 / 384]])(
    'mode B with %s spacings: the main beam under its secondary beams, which are now fixed', (spacings, main) => {
      const b = floorModes({ ...bay, spacings })[1]!, L = spacings * 3;
      expect(b.delta).toBeCloseTo(main(q * 3 * 9, L) / EI(1.6e-3) + q * 3 * 9 ** 4 / (384 * EI(6e-4)) + q * 3 ** 4 / (384 * EI(1.4e-5)), 9);
    });

  it('the modal mass of mode B weighs both by their deflections', () => {
    const [a, b] = floorModes(bay), db = q * 3 * 9 ** 4 / (384 * EI(6e-4)), Bb = 2 * 9 * (0.07) ** 0.25;
    const dp = 23 * q * 27 * 9 ** 3 / (648 * EI(1.6e-3)) * Math.min(1, Math.max(0.5, 9 / Bb));
    const Bp = Math.min(1.8 * 9 * (6e-4 * 9 / (1.6e-3 * 3)) ** 0.25, 2 / 3 * 27), Mp = 0.5 * 400 * 9 * Bp;
    expect(b!.mass).toBeCloseTo((db * a!.mass + dp * Mp) / (db + dp), 5);
    expect(floorModes({ ...bay, edge: 'main' })[1]!.mass).toBeLessThan(b!.mass);
    expect(floorModes({ ...bay, edge: 'secondary' })[0]!.mass).toBeCloseTo(a!.mass / 2, 6);
    expect(floorModes({ ...bay, spacings: 1 })).toHaveLength(1);
  });

  it('the response, its dynamic coefficient and its weighting', () => {
    const { ap, R } = walkingResponse(4.5, 20000, 0.03);
    expect(ap).toBeCloseTo(0.55 * 750 * Math.exp(-1.575) / 1200, 9);
    expect(R).toBeCloseTo(0.15 * 750 / (2 * Math.sqrt(2) * 600) / 0.005, 9);
    expect(walkingResponse(5.01, 20000, 0.03).R / R).toBeCloseTo(0.1 / 0.15, 9);
    expect(walkingResponse(3.24, 20000, 0.03).R / R).toBeCloseTo(0.9, 9);
    expect(walkingResponse(8.5, 20000, 0.03).R / walkingResponse(7, 20000, 0.03).R).toBeCloseTo(8 / 8.5, 9);
  });

  it('damping adds what the floor has', () => {
    expect(dampingOf(bay)).toBeCloseTo(0.03, 9);
    expect(dampingOf({ ...bay, openPlan: true })).toBeCloseTo(0.025, 9);
    expect(dampingOf({ ...bay, partitions: true })).toBeCloseTo(0.05, 9);
    expect(dampingOf({ ...bay, use: 'concourse', ceiling: false })).toBeCloseTo(0.01, 9);
  });

  it('below 3 Hz it fails, with its lowest frequency above 9 Hz the simplified method does not reach', () => {
    expect(assessFloor({ ...bay, Ib: 1e-4 }, 'peak')[0]).toMatchObject({ mode: 'A', verdict: 'fail' });
    expect(assessFloor({ ...bay, Lb: 4, spacings: 1 }, 'peak')[0]!.verdict).toBe('outside');
    const mixed = assessFloor({ ...bay, Ib: 4e-3 }, 'peak');
    expect(mixed[0]!.f0).toBeGreaterThan(9);
    expect(mixed[1]!.f0).toBeLessThan(9);
    expect(mixed.map((m) => m.verdict)).not.toContain('outside');
    const f = { ...bay, Ib: 1.2e-3, spacings: 1 }, [peak] = assessFloor(f, 'peak'), [response] = assessFloor(f, 'response');
    expect(peak!.ratio).toBeCloseTo(peak!.ap / 0.05, 9);
    expect(response!.ratio).toBeCloseTo(peak!.R / 8, 9);
    expect(assessFloor({ ...f, use: 'laboratory' }, 'peak')[0]!.verdict).toBe('fail');
  });

  it('the composite inertia equals the parts about their common axis', () => {
    const s = { a: 8e-3, iy: 1.6e-4, h: 0.4 }, slab = { tc: 0.08, hF: 0.06, light: false }, area = 2.25 / (200 / 38) * 0.08;
    const y = (8e-3 * 0.2 + area * 0.5) / (8e-3 + area);
    expect(uncrackedInertia(s, slab, 9, 3)).toBeCloseTo(1.6e-4 + 8e-3 * (y - 0.2) ** 2 + area * 0.08 ** 2 / 12 + area * (0.5 - y) ** 2, 12);
    const edge = 1.125 / (200 / 38) * 0.08, ye = (8e-3 * 0.2 + edge * 0.5) / (8e-3 + edge);
    expect(uncrackedInertia(s, slab, 9, 3, true)).toBeCloseTo(1.6e-4 + 8e-3 * (ye - 0.2) ** 2 + edge * 0.08 ** 2 / 12 + edge * (0.5 - ye) ** 2, 12);
    expect(slabInertia({ tc: 0.08, light: true })).toBeCloseTo(0.08 ** 3 / 12 * 22 / 200, 14);
  });
});
