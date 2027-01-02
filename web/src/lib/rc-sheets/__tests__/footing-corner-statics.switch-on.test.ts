import { describe, it, expect } from 'vitest';
import { pressureField } from '../../engine/foundation/pressure-field';
import { footingPunching } from '../footing-critical';
import type { FootingPlan } from '../footing-mechanics';
import { punchingReading, type PunchingSite } from '../footing-punching';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { FootingAction, FootingAdopted, FootingContext, FootingDemand, FootingRow } from '../footing-types';

const D = 0.434, FC = 25, N = 300;
const plan = (sx: number, sy: number, o: Partial<FootingPlan> = {}): FootingPlan => ({ B: 2, L: 2, xc: sx * 0.8, yc: sy * 0.8, b: 0.4, h: 0.4, ...o });
/** The action whose resultant falls at (rx, ry) from the middle of the base. */
const pressing = (p: FootingPlan, rx: number, ry: number): FootingAction => ({ combo: 'U', N, Mx: -N * (ry - p.yc), My: N * (rx - p.xc), Vx: 0, Vy: 0 });
const fieldAt = (p: FootingPlan, rx: number, ry: number) => pressureField(p.B, p.L, N, N * rx, N * ry);
const read = (p: FootingPlan, rx: number, ry: number, held = false) => footingPunching(fieldAt(p, rx, ry), p, D, pressing(p, rx, ry), 0, FC, held);

/** The stress of a plane of shear over two sides of length `a` meeting at a right angle, from its three equilibrium equations. */
function cornerByHand(rx: number, ry: number): number {
  const a = 0.4 + D / 2, q = (x: number, y: number) => (N / 4) * (1 + 3 * rx * x + 3 * ry * y);
  const side = 1 - a, n = 400;
  let inside = 0, ix = 0, iy = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = -1 + ((i + 0.5) * a) / n, y = -1 + ((j + 0.5) * a) / n, f = q(x, y) * (a / n) ** 2;
    inside += f; ix += f * x; iy += f * y;
  }
  const V = N - inside, c = -1 + (a / 2 + a) / 2;
  expect(-side).toBeCloseTo(-1 + a, 12);
  const mx = N * rx - ix - V * c, my = N * ry - iy - V * c;
  const J = (D * a ** 3) / 12 + (a * D ** 3) / 12 + 2 * D * a * (a / 4) ** 2, P = -2 * D * a * (a / 4) ** 2;
  const g = 0.4, bx = (g * (mx * J - my * P)) / (J * J - P * P), by = (g * (my * J - mx * P)) / (J * J - P * P);
  const ends = [[-1, -side], [-side, -side], [-side, -1]] as const;
  return Math.max(...ends.map(([x, y]) => Math.abs(V / (2 * a * D) + bx * (x - c) + by * (y - c)))) / 1000;
}

describe('a footing with its column at a corner or an edge punches by the statics of the column and the soil', () => {
  it.each([[0, 0], [0.12, 0.12], [0.1, -0.06], [-0.12, 0.15]])('the two sides of a corner bend about both axes at once: resultant at (%s, %s)', (rx, ry) => {
    expect(read(plan(-1, -1), rx, ry).vu / cornerByHand(rx, ry)).toBeCloseTo(1, 3);
  });

  it('under a moment about one axis alone, towards the corner, counting each axis on its own is short by the product of inertia', () => {
    const p = plan(-1, -1), a = 0.4 + D / 2, c = -1 + 0.75 * a, inside = (N / 4) * a * a, V = N - inside, pushed = inside * (-1 + a / 2);
    const J = (D * a ** 3) / 12 + (a * D ** 3) / 12 + 2 * D * a * (a / 4) ** 2, P = -2 * D * a * (a / 4) ** 2, M = 250;
    const act = { combo: 'U', N, My: -M + V * c + pushed + 0.8 * N, Mx: -(V * c + pushed + 0.8 * N), Vx: 0, Vy: 0 };
    const vu = footingPunching(fieldAt(p, 0, 0), p, D, act, 0, FC).vu, mean = V / (2 * a * D);
    const far = (0.4 * M * (0.75 * a * J + 0.25 * a * P)) / (J * J - P * P);
    expect(vu).toBeCloseTo((mean + far) / 1000, 6);
    expect((0.4 * M * 0.75 * a) / J).toBeLessThan(far);
  });

  it('the four corners and the four edges read the same', () => {
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => read(plan(x!, y!), 0.1 * x!, -0.06 * y!));
    for (const r of corners) { expect(r.position).toBe('corner'); expect(r.vu).toBeCloseTo(corners[0]!.vu, 9); }
    const edges = [[-1, 0], [1, 0], [0, 1], [0, -1]].map(([x, y]) => read(plan(x!, y!), x ? 0.1 * x : 0.05, x ? 0.05 : 0.1 * y!));
    for (const r of edges) { expect(r.position).toBe('edge'); expect(r.vu).toBeCloseTo(edges[0]!.vu, 9); }
  });

  it.each([[0, 0.83], [40, 0.73], [120, 0.53], [200, 0.66], [360, 0.93]])('an edge column that brings %s kN·m towards the middle of a 1.60 × 3.00 m footing takes %s MPa', (M, MPa) => {
    const p: FootingPlan = { B: 1.6, L: 3, xc: -0.6, yc: 0, b: 0.4, h: 0.4 }, load = 600;
    const f = pressureField(p.B, p.L, load, load * p.xc + M, 0);
    expect(footingPunching(f, p, D, { combo: 'U', N: load, Mx: 0, My: M, Vx: 0, Vy: 0 }, 0, FC).vu).toBeCloseTo(MPa, 2);
  });

  it('scales with the load, and turns with the axes', () => {
    const p = plan(-1, -1, { b: 0.5, h: 0.3, xc: -0.75, yc: -0.85 }), q = { ...p, b: 0.3, h: 0.5, xc: -0.85, yc: -0.75 };
    const r = read(p, 0.1, -0.06);
    expect(read(q, -0.06, 0.1).vu).toBeCloseTo(r.vu, 9);
    const a = pressing(p, 0.1, -0.06), twice = { ...a, N: 2 * a.N, Mx: 2 * a.Mx, My: 2 * a.My };
    expect(footingPunching(pressureField(2, 2, 2 * N, 0.2 * N, -0.12 * N), p, D, twice, 0, FC).vu).toBeCloseTo(2 * r.vu, 9);
  });

  it('the column\'s shear at its node turns with the depth to the top of the footing', () => {
    const p = plan(-1, -1), a = pressing(p, 0.1, -0.06), stub = 1.5, V = { Vx: 12, Vy: -7 };
    const moved = { ...a, ...V, My: a.My - stub * V.Vx, Mx: a.Mx + stub * V.Vy };
    const f = fieldAt(p, 0.1, -0.06);
    expect(footingPunching(f, p, D, moved, stub, FC).vu).toBeCloseTo(footingPunching(f, p, D, a, 0, FC).vu, 12);
  });

  it('round a whole section nothing changes: the shear and the column\'s moments, each in its worst sense', () => {
    const p = plan(0, 0), r = read(p, 0.15, -0.08), s = 0.4 + D, inside = (N / 4) * s * s;
    const J = (D * s ** 3) / 6 + (s * D ** 3) / 6 + (D * s ** 3) / 2;
    expect(r.position).toBe('interior');
    expect(r.vu).toBeCloseTo(((N - inside) / (4 * s * D) + (0.4 * N * (0.15 + 0.08) * (s / 2)) / J) / 1000, 6);
  });

  it('the section past the stirrups and the one past a drop follow the same statics', () => {
    const p = plan(-1, -1), site: PunchingSite = { plan: p, d: D, stub: 0, fc: FC, fy: 420, h: 0.5, cover: 0.05, reach: 1 };
    const one = [{ f: fieldAt(p, 0.1, -0.06), a: pressing(p, 0.1, -0.06), combo: 'U' }];
    const plain = punchingReading(one, site)!;
    const thin = punchingReading(one, site, { drop: { w: 0, hd: 1e-9 } })!;
    expect(thin.sections.find((x) => x.at === 'drop')!.vu).toBeCloseTo(plain.sections[0]!.vu, 6);
  });
});

describe('a footing at a corner whose moment a strap or a tie takes', () => {
  const summed = (p: FootingPlan, a: FootingAction, rx: number, ry: number): number => {
    const s = 0.4 + D / 2, J = (D * s ** 3) / 12 + (s * D ** 3) / 12 + 2 * D * s * (s / 4) ** 2;
    const inside = (N / 4) * s * s * (1 + 3 * (rx * Math.sign(p.xc) + ry * Math.sign(p.yc)) * (1 - s / 2)), V = N - inside;
    return (V / (2 * s * D) + (0.4 * 0.75 * s * (Math.abs(a.My) + Math.abs(a.Mx) + 2 * V * (0.75 * s - 0.2))) / J) / 1000;
  };
  it.each([[0, 0], [40, 0], [-40, 25], [60, -60]])('never reads less than the sum of both axes: column moments %s and %s kN·m', (My, Mx) => {
    const p = plan(-1, -1), a = { combo: 'U', N, Mx, My, Vx: 0, Vy: 0 }, r = footingPunching(fieldAt(p, 0, 0), p, D, a, 0, FC, true);
    expect(r.vu).toBeGreaterThanOrEqual(summed(p, a, 0, 0) - 1e-9);
  });

  const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], preferred: { x: 12, y: 12 }, columnBars: { count: 4, dia: 16, tension: false } };
  const base: FootingAdopted = { B: 2, L: 2, h: 0.5, ex: 0.8, ey: 0.8, x: { dia: 16, spacing: 0.15 }, y: { dia: 16, spacing: 0.15 } };
  const at = (balance: 'strap' | 'eccentric' | 'tie'): FootingDemand => ({
    key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.4, h: 0.4, storey: 3 },
    service: { combo: 'D + L', N: 200, Mx: -160, My: 160, Vx: 0, Vy: 0 }, lateralLeftOut: 0, combos: [{ combo: 'U', N, Mx: -240, My: 240, Vx: 0, Vy: 0 }], soil: { name: '', allowable: 300, presumed: true },
    edge: { anchor: [-1, -1], source: 'row', balance, partners: (['x', 'y'] as const).map((axis) => ({ axis, key: 'footing:n2', nodeId: 2, name: 'C2', L: 5.5, column: { b: 0.4, h: 0.4 }, permanent: 5000 })) },
  });
  const punching = (r: FootingRow) => r.punching!;
  it('the sheets tell the two apart', () => {
    for (const code of ['cirsoc201-2025', 'aci318-19'] as const) {
      const row = (balance: 'strap' | 'eccentric') => punching(rulesFor(code).footingRow(at(balance), ctx, base, makeFmt('.')));
      const free = plan(-1, -1), alone = footingPunching(fieldAt(free, 0, 0), free, D, pressing(free, 0, 0), 0, FC);
      expect(row('eccentric').vu).toBeCloseTo(alone.vu, 9);
      expect(row('strap').vu).not.toBeCloseTo(alone.vu, 3);
      expect(row('strap').bo).toBeCloseTo(alone.bo, 9);
    }
  });

  const moved = (d: FootingDemand, My: number, Mx: number): FootingDemand => ({ ...d, combos: [{ ...d.combos[0]!, My, Mx }] });
  it.each([[0, 0], [30, -20], [-45, 60]])('a tie leaves the column the moment that centres the soil, whatever the frame brings: %s and %s kN·m', (My, Mx) => {
    for (const code of ['cirsoc201-2025', 'aci318-19'] as const) {
      const r = punching(rulesFor(code).footingRow(moved(at('tie'), My, Mx), ctx, base, makeFmt('.')));
      expect(r.vu / cornerByHand(0, 0)).toBeCloseTo(1, 3);
    }
  });

  it('a tie along one axis leaves the other to the soil', () => {
    const d = at('tie'), one: FootingDemand = { ...moved(d, 25, -24), edge: { ...d.edge!, anchor: [-1, 0] } };
    const r = punching(rulesFor('cirsoc201-2025').footingRow(one, ctx, { ...base, ey: 0 }, makeFmt('.')));
    const p = plan(-1, 0), expected = footingPunching(fieldAt(p, 0, 24 / N), p, D, pressing(p, 0, 24 / N), 0, FC);
    expect(r.position).toBe('edge');
    expect(r.vu).toBeCloseTo(expected.vu, 9);
  });

  it('a tied base fails where the shear alone, with the frame\'s own moment, passed it', () => {
    const d = at('tie'), load = 200, p = plan(-1, -1, { B: 3, L: 3, xc: -1.3, yc: -1.3 });
    const heavy: FootingDemand = { ...d, service: { ...d.service!, Mx: 0, My: 0 }, combos: [{ combo: 'U', N: load, Mx: 0, My: 0, Vx: 0, Vy: 0 }] };
    const r = punching(rulesFor('cirsoc201-2025').footingRow(heavy, ctx, { ...base, B: 3, L: 3, ex: 1.3, ey: 1.3 }, makeFmt('.')));
    const even = pressureField(3, 3, load, 0, 0), centring = { ...heavy.combos[0]!, My: 1.3 * load, Mx: -1.3 * load };
    expect(footingPunching(even, p, D, heavy.combos[0]!, 0, FC, true).utilization).toBeLessThan(1);
    expect(r.vu).toBeCloseTo(footingPunching(even, p, D, centring, 0, FC).vu, 9);
    expect(r.utilization).toBeGreaterThan(1);
  });
});

describe('a pile at the corner of a cap', () => {
  const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
  const demand: FootingDemand = {
    key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 },
    service: { combo: 'D + L', N: 3000, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
    combos: [{ combo: 'U', N: 4200, Mx: 0, My: 0, Vx: 0, Vy: 0 }],
    soil: { name: 'S', allowable: 150 }, piles: { diameter: 0.5, length: 12, capacity: 1300, source: 'presumed', efficiency: 0.7 },
  };
  const row = rulesFor('cirsoc201-2025').footingRow(demand, ctx, undefined, makeFmt('.'));

  it('punches two sides that bend about the diagonal, from its push and its distance to their centroid', () => {
    const [x, y] = row.adopted.piles!.at[0]!, e = row.B / 2 - Math.abs(x), R = row.cap!.piles[0]!.factored, read = row.cap!.punching.find((p) => p.at === 'P1')!;
    expect(row.L / 2 - Math.abs(y)).toBeCloseTo(e, 9);
    const a = read.bo / 2, d = 2 * (a - e - (Math.sqrt(Math.PI) / 4) * 0.5);
    const mean = R / (2 * a * d), diagonal = (d * a ** 3 + a * d ** 3) / 12;
    expect(read.vu).toBeCloseTo((mean + (0.4 * R * (0.75 * a - e) * (a / 2)) / diagonal) / 1000, 3);
  });

  it('no longer asks for a cap twice as thick to keep it from punching', () => {
    expect(row.cap!.piles).toHaveLength(5);
    expect(row.h).toBeLessThan(1);
    expect(row.cap!.punching.every((p) => p.vu <= p.phiVc)).toBe(true);
  });
});
