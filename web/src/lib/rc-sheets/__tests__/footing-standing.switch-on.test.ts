/** Factored combinations whose resultant leaves the base, against hand statics: where the resultant falls, what the soil answers with, and the plan proposed. */
import { describe, it, expect } from 'vitest';
import { heldStrip, netField, pressureField } from '../../engine/foundation/pressure-field';
import { rulesFor } from '../codes';
import { bandReading } from '../footing-group';
import { bandAcross } from '../footing-mechanics';
import { makeFmt } from '../format';
import type { FootingAction, FootingAdopted, FootingContext, FootingDemand, FootingGroup, FootingRow } from '../footing-types';

const fmt = makeFmt('.');
const rowOf = (code: Parameters<typeof rulesFor>[0]) => rulesFor(code).footingRow;
const bars = { count: 8, dia: 16, tension: false };
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: bars, second: { columnBars: bars } };

const act = (combo: string, N: number, My = 0, Mx = 0, least = 0.9): FootingAction => ({ combo, N, Mx, My, Vx: 0, Vy: 0, dead: { least, most: least } });
const column = (n: number, x: number, y: number, combos: FootingAction[], N = 600): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y, z: 0 }, column: { b: 0.4, h: 0.4 },
  service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 1,
  combos: [act('1.2D+1.6L', 1.3 * N, 0, 0, 1.2), ...combos], soil: { name: 'S', allowable: 200 },
});
const mesh = { dia: 16, spacing: 0.15 };
const square = (B: number, h: number): FootingAdopted => ({ B, L: B, h, ex: 0, ey: 0, x: mesh, y: mesh, dowels: { count: 8, dia: 16 } });
const line = (r: FootingRow) => r.verifications.find((v) => v.label === 'rcSheets.v.footStands');
const rowIn = (r: FootingRow, combo: string) => r.combos.rows.find((k) => k.combo === combo)!;

describe('an isolated footing whose own load leaves it', () => {
  const E = '0.9D+E';

  it.each(['cirsoc201-2025', 'aci318-19'] as const)('%s: N = 600 with M = 900 on 2 × 2 × 0.5 falls 900/(600 + 0.9·50) = 1.395 m out and fails', (code) => {
    const r = rowOf(code)(column(1, 0, 0, [act(E, 600, 900)]), ctx, square(2, 0.5), fmt);
    expect(line(r)).toMatchObject({ ok: false });
    expect(line(r)!.ratio).toBeCloseTo(900 / 645, 6);
    expect(line(r)!.demand).toContain(E);
    expect(r.status).toBe('fail');
    expect(r.utilization).toBeGreaterThanOrEqual(900 / 645 - 1e-6);
    expect(rowIn(r, E)).toMatchObject({ ok: false });
  });

  it('says nothing while the load alone stays on the base', () => {
    const r = rowOf('cirsoc201-2025')(column(1, 0, 0, [act(E, 600, 300)]), ctx, square(2, 0.5), fmt);
    expect(line(r)).toBeUndefined();
    expect(rowIn(r, E).ok).toBe(true);
  });

  it('reads the moments about both axes', () => {
    const at = (Mx: number, My: number) => line(rowOf('cirsoc201-2025')(column(1, 0, 0, [act(E, 600, My, Mx)]), ctx, square(2, 0.5), fmt));
    expect(at(700, 0)!.ratio).toBeCloseTo(700 / 645, 6);
    expect(at(-700, 0)!.ratio).toBeCloseTo(700 / 645, 6);
    expect(at(620, 620)).toMatchObject({ ok: true });
    expect(at(620, 620)!.ratio).toBeCloseTo(620 / 645, 6);
    expect(at(620, 700)!.ratio).toBeCloseTo(700 / 645, 6);
  });

  it('held by its weight, it is designed for the pressure of both less the weight', () => {
    const r = rowOf('cirsoc201-2025')(column(1, 0, 0, [act(E, 100, 105)], 200), ctx, square(2, 0.5), fmt);
    expect(line(r)).toMatchObject({ ok: true });
    expect(line(r)!.ratio).toBeCloseTo(105 / 145, 6);
    const contact = 3 * (1 - 105 / 145), q = (2 * 145) / (contact * 2), w = 45 / 4;
    const start = 1 - contact, arm = (x: number) => x - 0.2;
    let mu = 0;
    for (let k = 0; k < 8000; k++) { const x = 0.2 + ((k + 0.5) * 0.8) / 8000; mu += (Math.max(0, (q * (x - start)) / contact) - w) * 2 * arm(x) * (0.8 / 8000); }
    const [gravity] = [(260 / 4) * 2 * 0.8 ** 2 / 2];
    expect(mu).toBeGreaterThan(gravity);
    expect(r.x!.mu / mu).toBeCloseTo(1, 2);
  });

  it('a pull with a moment is read too: 20 kN up and 60 kN·m on 2 × 2 × 0.5 fall 60/(45 − 20) = 2.4 m out', () => {
    const r = rowOf('cirsoc201-2025')(column(1, 0, 0, [act(E, -20, 60)]), ctx, square(2, 0.5), fmt);
    expect(r.verifications.find((v) => v.label === 'rcSheets.v.footUplift')).toMatchObject({ ok: true });
    expect(line(r)!.ratio).toBeCloseTo(2.4, 6);
    expect(r.status).toBe('fail');
  });

  it('counts the weight at the combination\'s own dead factor', () => {
    const at = (least: number) => line(rowOf('cirsoc201-2025')(column(1, 0, 0, [act(E, 100, 135, 0, least)]), ctx, square(2, 0.5), fmt))!;
    expect(at(0.9)).toMatchObject({ ok: true });
    expect(at(0.6)).toMatchObject({ ok: false });
    expect(at(0.6).ratio).toBeCloseTo(135 / 130, 6);
  });
});

describe('the footing proposed', () => {
  it.each([600, 900, 2000])('stands under N = 600 with M = %i, both ways, and a plan 20 cm shorter does not', (M) => {
    for (const k of [act('E', 600, M), act('E', 600, -M), act('E', 600, 0, M)]) {
      const d = column(1, 0, 0, [k]), r = rowOf('cirsoc201-2025')(d, ctx, undefined, fmt);
      expect(r.status).toBe('ok');
      expect(r.sizing.reached).toBe(true);
      const held = 600 + 0.9 * 25 * r.h * r.B * r.L;
      expect(M / held).toBeLessThan(Math.min(r.B, r.L) / 2);
      const less = square(r.B - 0.2, r.h), out = M / (600 + 0.9 * 25 * r.h * less.B * less.L) >= less.B / 2;
      const small = rowOf('cirsoc201-2025')(d, ctx, less, fmt);
      expect(small.status === 'fail' || !out).toBe(true);
    }
  });

  it('no factored combination passes with a zero demand', () => {
    for (let M = 100; M <= 3000; M += 100) {
      const r = rowOf('cirsoc201-2025')(column(1, 0, 0, [act('E', 600, M)]), ctx, undefined, fmt);
      const lever = r.B / 2 - 0.2, least = Math.max(0, M / 2 - 600 * 0.2);
      expect(r.x!.mu, `M = ${M}`).toBeGreaterThan(Math.min(least, 600 * lever) * 0.5);
    }
  });
});

describe('footings under several columns', () => {
  const pair = (M: number) => ({ ...column(1, 0, 0, [act('E', 300, 0, M)]), carried: column(2, 3, 0, [act('E', 300, 0, M)]) });

  it('a combined footing fails where the two together leave it across', () => {
    const free = rowOf('cirsoc201-2025')(pair(0), ctx, undefined, fmt), a = free.adopted;
    const r = rowOf('cirsoc201-2025')(pair(900), ctx, a, fmt);
    const e = 1800 / (600 + 0.9 * 25 * a.h * a.B * a.L);
    expect(e).toBeGreaterThan(a.L / 2);
    expect(line(r)).toMatchObject({ ok: false });
    expect(line(r)!.ratio).toBeCloseTo(e / (a.L / 2), 6);
    expect(r.status).toBe('fail');
  });

  it('and is proposed wide enough to stand', () => {
    const r = rowOf('cirsoc201-2025')(pair(900), ctx, undefined, fmt);
    expect(1800 / (600 + 0.9 * 25 * r.h * r.B * r.L)).toBeLessThan(r.L / 2);
    expect(r.status).toBe('ok');
  });

  const group = (kind: 'strip' | 'mat', M: number): FootingDemand => {
    const at: Array<[number, number]> = kind === 'strip' ? [[0, 0], [4, 0], [8, 0]] : [[0, 0], [5, 0], [0, 5], [5, 5]];
    const members = at.map(([x, y], i) => column(i + 1, x, y, [act('E', 200, 0, M)]));
    const g: FootingGroup = { kind, members, ...(kind === 'strip' ? { axis: 'x' as const } : {}), reason: 'overlap' };
    return { ...members[0]!, group: g };
  };

  it.each(['strip', 'mat'] as const)('a %s fails where its columns together leave it, and is proposed standing', (kind) => {
    const M = kind === 'strip' ? 500 : 2500, n = kind === 'strip' ? 3 : 4;
    const small = rowOf('cirsoc201-2025')(group(kind, 0), ctx, undefined, fmt).adopted;
    const r = rowOf('cirsoc201-2025')(group(kind, M), ctx, small, fmt);
    const drops = Object.values(small.punching ?? {}).some((p) => p.drop);
    const e = (n * M) / (n * 200 + 0.9 * 25 * small.h * small.B * small.L);
    expect(e).toBeGreaterThan(small.L / 2);
    expect(line(r)).toMatchObject({ ok: false });
    if (!drops) expect(line(r)!.ratio).toBeCloseTo(e / (small.L / 2), 6);
    expect(r.status).toBe('fail');
    const p = rowOf('cirsoc201-2025')(group(kind, M), ctx, undefined, fmt);
    expect((n * M) / (n * 200 + 0.9 * 25 * p.h * p.B * p.L)).toBeLessThan(p.L / 2);
    expect(line(p)?.ok ?? true).toBe(true);
  });
});

describe('the pressure that holds a base and its bands', () => {
  const sum = (f: { at(x: number, y: number): number }, B: number, L: number) => {
    let N = 0, M = 0;
    const n = 400;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = -B / 2 + ((i + 0.5) * B) / n, y = -L / 2 + ((j + 0.5) * L) / n, q = (f.at(x, y) * B * L) / n ** 2; N += q; M += q * x; }
    return { N, M };
  };

  it('answers the load and its moment, weight apart', () => {
    for (const [N, M] of [[100, 105], [-20, 20], [50, 70]] as const) {
      const r = sum(netField(2, 2, N, M, 0, 100), 2, 2);
      expect(r.N).toBeCloseTo(N, 0);
      expect(r.M).toBeCloseTo(M, 0);
    }
    expect(netField(2, 2, 100, 250, 0, 100).overturns).toBe(true);
    expect(netField(2, 2, -120, 1, 0, 100).overturns).toBe(true);
  });

  it('keeps equilibrium on the last corner in contact, and meets the plane found by iteration there', () => {
    for (const [ex, ey] of [[0.8, 0.8], [0.9, 0.7], [-0.95, 0.6], [0.78, -0.73]] as const) {
      const f = pressureField(2, 2, 600, 600 * ex, 600 * ey), n = 1000;
      let N = 0, My = 0, Mx = 0;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = -1 + (i + 0.5) / 500, y = -1 + (j + 0.5) / 500, q = f.at(x, y) * 4e-6; N += q; My += q * x; Mx += q * y; }
      expect(f.overturns).toBe(false);
      expect(N / 600).toBeCloseTo(1, 3);
      expect(My / (600 * ex)).toBeCloseTo(1, 3);
      expect(Mx / (600 * ey)).toBeCloseTo(1, 3);
    }
    const inner = pressureField(2, 2, 600, 600 * 0.7499, 600 * 0.7499), outer = pressureField(2, 2, 600, 600 * 0.7501, 600 * 0.7501);
    expect(outer.qMax / inner.qMax).toBeCloseTo(1, 1);
    expect(outer.at(0.9, 0.9) / inner.at(0.9, 0.9)).toBeCloseTo(1, 1);
    expect(pressureField(2, 2, 600, 600, 100).overturns).toBe(true);
  });

  it('a band past its own weight is held by its neighbours only where the base stands', () => {
    const r = sum(heldStrip(4, 100, 500), 4, 1);
    expect(r.N).toBeCloseTo(100, 6);
    expect(r.M).toBeCloseTo(500, 1);
    const cols = [{ demand: {} as never, x: 0, y: 0, b: 0.4, h: 0.4, anchor: [0, 0] as [number, number], N: 100, w: 500 }];
    const held = bandReading({ B: 4, L: 8 }, 'x', -1, 1, cols, 0.5, 0, true);
    const q = (x: number) => 25 + (12 * 500 * x) / 64;
    let mu = 0;
    for (let k = 0; k < 4000; k++) { const x = 0.2 + ((k + 0.5) * 1.8) / 4000; mu += q(x) * (x - 0.2) * (1.8 / 4000); }
    expect(held.mBottom).toBeGreaterThan(mu * 0.99);
    expect(held.mTop).toBeGreaterThan(0);
    expect(bandReading({ B: 4, L: 8 }, 'x', -1, 1, cols, 0.5).qMax).toBe(Infinity);
    expect(bandAcross(100, 500, 4, 0, 0.2, 0.5, true).mu).toBeCloseTo(mu, 1);
    expect(bandAcross(100, 500, 4, 0, 0.2, 0.5, false).mu).toBe(0);
  });
});
