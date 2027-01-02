/**
 * A wall's P–M checks take φ from CIRSOC 201-2025 Tabla 21.2.2, ADN 500 (εty = 0,0025), at the
 * axial load where the extreme bar strains εt = 0,004: φ = 0,65 + 0,25·(0,004 − 0,0025)/0,003 =
 * 0,775. (The 2005 ramp, εy to 0,005, gives 0,80.)
 *
 * The hand section: a rectangle b × t, compressed on one face, the Whitney block a = 0,85·c, each
 * bar εs = 0,003·(c − ds)/c, fs = Es·εs within ±fy, the concrete a compressed bar displaces taken
 * out. c is fixed by εt = 0,004 at the farthest bar; Pu = φ·Pn and the capacity there φ·Mn.
 */
import { describe, it, expect, vi } from 'vitest';
import { cirsoc201Engine } from '../../engine/codes/argentina/cirsoc201-engine';
import { wallInPlane, wallInPlaneCombinations, wallOutOfPlane, wallOutOfPlaneCombinations, wallVerticalBars } from '../wall-member';
import type { WallReinforcement } from '../../design-contract/reinforcement';

const fc = 25, fy = 500, Es = 200000, ecu = 0.003, fcd = 0.85 * fc * 1000;
const phi = 0.65 + 0.25 * (0.004 - 0.0025) / 0.003;

/** Bars as (depth from the compressed face, area); moment about the mid-depth `half`. */
function hand(width: number, half: number, bars: Array<{ ds: number; area: number }>) {
  const dt = Math.max(...bars.map((x) => x.ds));
  const c = ecu * dt / (ecu + 0.004);
  const a = 0.85 * c;
  let N = fcd * width * a, M = fcd * width * a * (half - a / 2);
  for (const x of bars) {
    const eps = ecu * (c - x.ds) / c;
    const fs = Math.max(-fy, Math.min(fy, Es * eps)) * 1000 - (eps > 0 && x.ds <= a ? fcd : 0);
    N += x.area * fs; M += x.area * fs * (half - x.ds);
  }
  return { N, M };
}

const r: WallReinforcement = { vertical: { diameter: 12, spacing: 0.2 }, horizontal: { diameter: 10, spacing: 0.2 }, curtains: 2 };
const a12 = Math.PI * 0.012 ** 2 / 4;

describe('a wall, ADN 500, in the transition zone', () => {
  it('out of its plane: a metre strip, both curtains', () => {
    // t = 0,20; the curtains at ±(0,10 − 0,025 − 0,010 − 0,006) = ±0,059; 5Ø12 per metre each.
    const t = 0.2, y = t / 2 - 0.025 - 0.010 - 0.006;
    const { N, M } = hand(1, t / 2, [{ ds: t / 2 - y, area: a12 / 0.2 }, { ds: t / 2 + y, area: a12 / 0.2 }]);
    const length = 3;
    const muV = 40;
    const [v] = wallOutOfPlane({ length, thickness: t, cover: 0.025, fc, fy, pu: phi * N * length, mu: 0, muV, muH: 0, r });
    expect(muV / v!.utilization).toBeCloseTo(phi * M, 1);
  });

  it('in its plane: the length as the depth', () => {
    const length = 2, t = 0.2;
    const bars = wallVerticalBars(length, t, 0.025, r);
    // Compression at −x: a bar's depth is length/2 + x.
    const { N, M } = hand(t, length / 2, bars.map((x) => ({ ds: length / 2 + x.x, area: x.area })));
    const mu = 500;
    const res = wallInPlane({ length, thickness: t, cover: 0.025, fc, fy, pu: phi * N, mu, r });
    expect(res.phiMn).toBeCloseTo(phi * M, 0);
  });
});

it('shares one in-plane section across signed moments, axial limits and pure axial loads', () => {
  const base = { length: 3, thickness: 0.2, cover: 0.025, fc, fy, r };
  const loads = [
    { pu: 600, mu: 100 }, { pu: -50, mu: -100 }, { pu: 600, mu: 0 },
    { pu: -50, mu: -0 }, { pu: 1e8, mu: 50 }, { pu: -1e8, mu: 50 },
  ];
  const expected = loads.map((k) => wallInPlane({ ...base, ...k }));
  const kernel = cirsoc201Engine('Section').prototype;
  const curve = vi.spyOn(kernel, 'curve'), free = vi.spyOn(kernel, 'free');
  const capacity = vi.spyOn(kernel, 'momentCapacityAtAxial');
  try {
    expect(wallInPlaneCombinations(base, [])).toEqual([]);
    const checks = wallInPlaneCombinations(base, loads);
    expect(checks).toStrictEqual(expected);
    expect(checks[2]!.c).toBe(Infinity);
    expect(checks[3]!.c).toBeUndefined();
    expect(checks.slice(4).map((x) => x.utilization)).toEqual([Infinity, Infinity]);
    expect(capacity.mock.calls.map((args) => args[2])).toEqual([100000, -100000]);
    expect(curve).toHaveBeenCalledTimes(1);
    expect(free).toHaveBeenCalledTimes(1);
    expect(() => wallInPlaneCombinations(base, [...loads, { pu: 100, mu: NaN }])).toThrow();
    expect(free).toHaveBeenCalledTimes(2);
  } finally {
    capacity.mockRestore();
    curve.mockRestore();
    free.mockRestore();
  }
});

it('reuses strip capacities only at the same end forces and moment direction', () => {
  const forces = { n: 600, mx: 0, my: 0, vx: 0, vy: 0 };
  const r: WallReinforcement = { curtains: 2, vertical: { diameter: 12, spacing: 0.2 }, horizontal: { diameter: 8, spacing: 0.2 } };
  const o = { length: 3, thickness: 0.2, cover: 0.025, fc, fy, pu: 600, mu: 100, muV: 5, muH: 0, r };
  const capacity = vi.spyOn(cirsoc201Engine('Section').prototype, 'momentCapacityAtAxial');
  try {
    for (const input of [o, { ...o, mu: 110 }, { ...o, muV: -5 }, { ...o, cover: 0.03 }]) {
      const expected = wallOutOfPlane(input);
      capacity.mockClear();
      expect(wallOutOfPlane(input, forces)).toEqual(expected);
      expect(wallOutOfPlane(input, forces)).toEqual(expected);
      expect(capacity).toHaveBeenCalledTimes(2);
    }
    expect(wallOutOfPlane({ ...o, pu: 1e8 }, forces)[0]!.utilization).toBe(Infinity);
    expect(capacity).toHaveBeenCalledTimes(2);
  } finally {
    capacity.mockRestore();
  }
});

it('checks each load on one strip per trial, including both directions for an offset curtain', () => {
  const loads = [
    { pu: 0, mu: 0, muV: 0, muH: 1 },
    { pu: 100, mu: 20, muV: 5, muH: -2 },
    { pu: -50, mu: -30, muV: -4, muH: 0 },
    { pu: 1e8, mu: 0, muV: 1, muH: 0 },
  ];
  for (const [curtains, thickness] of [[1, 0.08], [2, 0.2]] as const) {
    const base = { length: 3, thickness, cover: 0.025, fc, fy, r: { ...r, curtains } };
    const expected = loads.map((load) => wallOutOfPlane({ ...base, ...load }));
    const kernel = cirsoc201Engine('Section').prototype;
    const curve = vi.spyOn(kernel, 'curve'), free = vi.spyOn(kernel, 'free');
    const capacity = vi.spyOn(kernel, 'momentCapacityAtAxial');
    try {
      expect(wallOutOfPlaneCombinations(base, [])).toEqual([]);
      expect(wallOutOfPlaneCombinations(base, loads.slice(0, 1))).toStrictEqual(expected.slice(0, 1));
      expect(curve).not.toHaveBeenCalled();
      const checks = wallOutOfPlaneCombinations(base, loads);
      expect(checks).toStrictEqual(expected);
      expect(checks[3]![0]!.utilization).toBe(Infinity);
      expect(curve).toHaveBeenCalledTimes(1);
      expect(free).toHaveBeenCalledTimes(1);
      // Signed moments in N·m, at both ends. The last load is outside the axial range.
      expect(capacity.mock.calls.map((args) => args[1])).toEqual(curtains === 1
        ? [5000, -5000, 5000, -5000, -4000, 4000, -4000, 4000]
        : [5000, 5000, -4000, -4000]);
    } finally {
      capacity.mockRestore();
      curve.mockRestore();
      free.mockRestore();
    }
  }
});

it('releases the prepared strip if the engine rejects a later load', () => {
  const base = { length: 3, thickness: 0.2, cover: 0.025, fc, fy, r };
  const load = { pu: 100, mu: 20, muV: 5, muH: 0 };
  const free = vi.spyOn(cirsoc201Engine('Section').prototype, 'free');
  try {
    expect(() => wallOutOfPlaneCombinations(base, [load, { ...load, muV: NaN }])).toThrow();
    expect(free).toHaveBeenCalledTimes(1);
  } finally {
    free.mockRestore();
  }
});

describe('a wall pulled along its axis', () => {
  const bars: WallReinforcement = { curtains: 2, vertical: { diameter: 10, spacing: 0.2 }, horizontal: { diameter: 8, spacing: 0.2 } } as WallReinforcement;
  const base = { length: 3, thickness: 0.2, cover: 0.025, fc: 25, fy: 420, r: bars };

  it('uses its tension capacity in plane where no moment comes with the pull', () => {
    const r = wallInPlane({ ...base, pu: -300, mu: 0 });
    expect(r.utilization).toBeGreaterThan(0.1);
    expect(wallInPlane({ ...base, pu: -5000, mu: 0 }).ok).toBe(false);
  });

  it('bends its vertical strip out of plane with the pull, which leaves it less than with none', () => {
    const none = wallOutOfPlane({ ...base, pu: 0, mu: 0, muV: 5, muH: 0 })[0]!;
    const pulled = wallOutOfPlane({ ...base, pu: -600, mu: 0, muV: 5, muH: 0 })[0]!;
    expect(pulled.utilization).toBeGreaterThan(none.utilization);
  });
});

describe('a wall\'s edge bars', () => {
  it('known wrong result: #2670 leave out of the section a distributed bar they crowd, and count every bar that fits', () => {
    const mesh: WallReinforcement = { curtains: 2, vertical: { diameter: 12, spacing: 0.2 }, horizontal: { diameter: 12, spacing: 0.2 }, boundary: { count: 8, diameter: 25 } } as WallReinforcement;
    const bars = wallVerticalBars(1.1, 0.2, 0.03, mesh);
    const edge = bars.filter((b) => b.boundary), plain = bars.filter((b) => !b.boundary);
    expect(edge).toHaveLength(2 * 8);
    const expected = [-0.502, -1.004 / 6, 0, 1.004 / 6, 0.502];
    for (const sign of [-1, 1]) expect(plain.filter(p => sign * p.y > 0).map(p => p.x)).toEqual(expected.map(x => expect.closeTo(x, 9)));
    expect(plain.reduce((sum, p) => sum + p.area, 0)).toBeCloseTo(10 * Math.PI * 0.006 ** 2, 12);
    for (const p of plain) for (const e of edge) expect(Math.hypot(p.x - e.x, p.y - e.y) - (0.012 + 0.025) / 2).toBeGreaterThanOrEqual(0.025 - 1e-9);
    expect(plain.length).toBeLessThan(2 * (Math.floor(1.1 / 0.2) + 1));
  });
});
