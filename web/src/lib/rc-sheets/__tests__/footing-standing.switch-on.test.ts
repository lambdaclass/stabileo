/** Factored combinations whose resultant leaves the base, against hand statics: where the resultant falls, what the soil answers with, and the plan proposed. */
import { describe, it, expect } from 'vitest';
import { netField, pressureField, SEATED, stripField } from '../../engine/foundation/pressure-field';
import { rulesFor } from '../codes';
import { bandReading } from '../footing-band';
import { groupStanding } from '../footing-group';
import { footingDetail } from '../footing-detail';
import { bandAcross, faceReading, reachesAlong } from '../footing-mechanics';
import { makeFmt } from '../format';
import type { FootingAction, FootingAdopted, FootingContext, FootingDemand, FootingGroup, FootingRow } from '../footing-types';

const fmt = makeFmt('.');
const R = rulesFor('cirsoc201-2025').bends;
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

describe('the side a base lifts from', () => {
  const E = '0.9D+E';
  /** 3 × 3 × 0.5 m with 1 m of fill, the column 1 m off its middle: 2.3 m of base hang from it by their weight. */
  const far = { ...column(1, 0, 0, [{ ...act(E, 60, 160) }], 300), founding: -1.5 };
  const base: FootingAdopted = { ...square(3, 0.5), ex: -1, x: { dia: 12, spacing: 0.1 } };
  const top = (r: FootingRow) => r.verifications.filter((v) => /footLifted[XY]$/.test(v.label));
  const run = (d: FootingDemand, a?: FootingAdopted) => rowOf('cirsoc201-2025')(d, ctx, a, fmt);

  it('pulls its top and shears it upward: both are read, and out past the critical section', () => {
    const w = 0.9 * (25 * 0.5 + 18), held = 9 * w, N = 60 + held, contact = 3 * (1.5 - 220 / N), start = 1.5 - contact, q = (2 * N) / (3 * contact);
    const V = (x: number) => (q * Math.max(0, x - start) ** 2) / (2 * contact) - w * (x + 1.5);
    expect(start).toBeLessThan(0.8);
    const r = rowOf('cirsoc201-2025')(far, ctx, base, fmt), hang = [...Array(400).keys()].map((k) => -1.5 + (k * 2.3) / 400);
    const M = (s: number) => { let m = 0; for (let k = 0; k < 4000; k++) { const x = -1.5 + ((k + 0.5) * (s + 1.5)) / 4000; m += ((x > start ? (q * (x - start)) / contact : 0) - w) * (s - x) * ((s + 1.5) / 4000); } return m * 3; };
    expect(r.x!.lifted!.mu / -M(0.8)).toBeCloseTo(1, 2);
    expect(r.x!.lifted!.vu / (3 * Math.max(...hang.map((x) => -V(x))))).toBeCloseTo(1, 1);
    expect(r.x!.lifted!.vu).toBeGreaterThan(-3 * V(0.8 - r.layers.dx) * 1.1);
    expect(r.x!.vu).toBeLessThan(r.x!.lifted!.vu);
  });

  it('with no top bars the footing fails: the concrete takes none of it', () => {
    for (const d of [far, { ...far, combos: [far.combos[0]!, act(E, 60, 121)] }]) {
      const r = run(d, base);
      expect(line(r)!.ok).toBe(true);
      expect(r.x!.lifted!).toMatchObject({ asProvided: 0, phiMn: 0, phiVc: 0 });
      expect(top(r)).toHaveLength(1);
      expect(top(r)[0]).toMatchObject({ label: 'rcSheets.v.footLiftedX', ok: false, capacity: '—' });
      expect([r.status, r.utilization, rowIn(r, E).ok, rowIn(r, E).ratio]).toEqual(['fail', Infinity, false, Infinity]);
    }
  });

  it('its bars take the moment and the shear, no fewer than the minimum, hooked at the edge', () => {
    const at = (tops: FootingAdopted['tops'], h = 0.5) => run(far, { ...base, h, tops }), n = (s: number, dia: number) => Math.ceil((3 - 0.1 - dia / 1000) / s - 1e-9) + 1;
    const r = at({ x: { dia: 16, spacing: 0.2 } }), k = r.x!.lifted!, As = n(0.2, 16) * Math.PI * 0.8 ** 2, d = 0.5 - 0.05 - 0.008;
    expect(k.asProvided).toBeCloseTo(As, 1);
    const a = (As * 1e-4 * 420) / (0.85 * 25 * 3);
    expect(k.phiMn / (0.9 * As * 1e-4 * 420e3 * (d - a / 2))).toBeCloseTo(1, 2);
    expect(k.asReq).toBeCloseTo(0.0018 * 300 * 50, 6);
    expect([top(r)[0]!.ok, rowIn(r, E).ok]).toEqual([true, true]);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
    expect(r.verifications.find((v) => v.label === 'rcSheets.v.footShearX' && v.demand!.startsWith('↑'))).toMatchObject({ ok: true, demand: `↑ ${fmt(k.vu, 1)} kN` });
    expect(r.verifications.find((v) => v.label === 'rcSheets.v.footTopAnchor')).toMatchObject({ ok: true });
    const few = at({ x: { dia: 12, spacing: 0.25 } });
    expect(few.x!.lifted!.phiMn).toBeGreaterThan(few.x!.lifted!.mu);
    expect([top(few)[0]!.ok, few.status]).toEqual([false, 'fail']);
    expect(at({ x: { dia: 25, spacing: 0.3 } }, 0.35).verifications.find((v) => v.label === 'rcSheets.v.footTopAnchor')).toMatchObject({ ok: false });
    expect(at({ x: { dia: 12, spacing: 0.4 } }).verifications.find((v) => v.label === 'rcSheets.v.footSpacingTop')).toMatchObject({ ok: false });
  });

  it('is proposed with them, along the axis it lifts on, and they are drawn over the bottom mesh', () => {
    for (const M of [600, 900, 2000]) for (const [k, dir] of [[act('E', 600, M), 'x'], [act('E', 600, 0, M), 'y']] as const) {
      const r = run(column(1, 0, 0, [k])), m = r.adopted.tops![dir]!;
      expect(Object.keys(r.adopted.tops!)).toEqual([dir]);
      expect(top(r)).toHaveLength(1);
      expect([top(r)[0]!.ok, r.status]).toEqual([true, 'ok']);
      const det = footingDetail(r, R);
      expect(det.tops).toHaveLength(1);
      expect(det.tops[0]).toMatchObject({ dir, dia: m.dia, hooked: true });
      expect(det.tops[0]!.z).toBeCloseTo(r.h - 0.05 - m.dia / 2000, 9);
      expect(det.tops[0]!.positions.length * Math.PI * (m.dia / 20) ** 2).toBeCloseTo(r[dir]!.lifted!.asProvided, 1);
    }
    expect(run(column(1, 0, 0, [act(E, 600, 300)])).adopted.tops).toBeUndefined();
  });

  it('a pull its weight holds bends the whole top, moment or not', () => {
    const d = { ...column(1, 0, 0, [act(E, -40)]), founding: -1.5 }, r = run(d, square(3, 0.5)), arm = 1.5 - 0.2;
    expect(r.verifications.find((v) => v.label === 'rcSheets.v.footUplift')?.ok).toBe(true);
    for (const k of [r.x!, r.y!]) expect(k.lifted!.mu / ((40 / 9) * 3 * arm ** 2 / 2)).toBeCloseTo(1, 2);
    expect(r.status).toBe('fail');
    const p = run(d);
    expect(Object.keys(p.adopted.tops!)).toEqual(['x', 'y']);
    expect(top(p).map((v) => v.ok)).toEqual([true, true]);
    expect(p.y!.lifted!.asProvided).toBeGreaterThanOrEqual(p.y!.lifted!.asReq - 1e-6);
  });

  it('says nothing where the load alone stays on the base', () => {
    expect(top(rowOf('cirsoc201-2025')(column(1, 0, 0, [act(E, 600, 300)]), ctx, square(2, 0.5), fmt))).toEqual([]);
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

  it('a pair that leans together asks each band for what its own share of the base leaves it', () => {
    const r = rowOf('cirsoc201-2025')(pair(900), ctx, undefined, fmt);
    const w = 0.9 * 25 * r.h, held = (w * r.B * r.L) / 2, e = 900 / (300 + held), contact = 3 * (r.L / 2 - e), out = r.L / 2 - 0.2;
    const mu = (300 + held) * (out - contact / 3) - (held / r.L) * out ** 2 / 2;
    expect(r.y!.mu / mu).toBeCloseTo(1, 1);
    const over = r.verifications.filter((v) => v.label === 'rcSheets.v.footLiftedY');
    expect(over.map((v) => v.ok)).toEqual([true, true]);
    expect(Object.keys(r.adopted.tops!)).toEqual(['y']);
    expect(r.status).toBe('ok');
    const det = footingDetail(r, R);
    expect(det.tops.map((l) => l.dir)).toEqual(r.adopted.top ? ['x', 'y'] : ['y']);
    if (r.adopted.top) expect(det.tops[1]!.z).toBeLessThan(det.tops[0]!.z);
    const bare = rowOf('cirsoc201-2025')(pair(900), ctx, { ...r.adopted, tops: undefined }, fmt);
    expect(bare.verifications.filter((v) => v.label === 'rcSheets.v.footLiftedY').map((v) => v.ok)).toEqual([false, false]);
    expect([bare.status, bare.utilization]).toEqual(['fail', Infinity]);
  });

  it('a drop off the middle weighs where it is: towards the edge the load leans to, it tips the base over it', () => {
    const at: Array<[number, number]> = [[-2, 0], [2, 0]];
    const M = 1175, members = at.map(([x, y], i) => column(i + 1, x, y, [act('E', 40, i ? 0 : M)]));
    const g: FootingGroup = { kind: 'strip', axis: 'x', members, reason: 'overlap' };
    const base = { B: 6, L: 4, h: 0.4, ex: 2, ey: 0 }, bare = groupStanding(g, base)!, W = 25 * 6 * 4 * 0.4;
    expect(bare.ratio).toBeCloseTo(M / (80 + 0.9 * W) / 3, 6);
    const drop = (n: number) => groupStanding(g, { ...base, punching: { [`footing:n${n}`]: { drop: { w: 0.8, hd: 0.5 } } } } as never)!;
    expect(drop(2).weight - W).toBeGreaterThan(20);
    const Wd = drop(2).weight - W;
    expect(drop(2).ratio).toBeCloseTo((M + 0.9 * Wd * 2) / (80 + 0.9 * (W + Wd)) / 3, 6);
    expect(drop(1).ratio).toBeCloseTo((M - 0.9 * Wd * 2) / (80 + 0.9 * (W + Wd)) / 3, 6);
    expect(drop(2).ratio).toBeGreaterThan(M / (80 + 0.9 * (W + Wd)) / 3);
  });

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
    if (kind === 'strip') {
      expect(p.adopted.tops?.y).toBeDefined();
      expect(p.verifications.filter((v) => v.label === 'rcSheets.v.footLiftedY').map((v) => v.ok)).toEqual([true, true, true]);
      const bare = rowOf('cirsoc201-2025')(group(kind, M), ctx, { ...p.adopted, tops: { x: p.adopted.tops?.x } }, fmt);
      expect([bare.status, bare.utilization]).toEqual(['fail', Infinity]);
    }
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

  it('a narrow strip along one edge answers the whole load, and meets the plane found by iteration', () => {
    const p = { B: 2, L: 3, xc: 0, yc: 0, b: 0.4, h: 0.4 };
    for (const u of [0.91, 0.95, 0.985, 0.995, 0.999, -0.97]) {
      const x = pressureField(2, 3, 600, 600 * u, 0), y = pressureField(2, 3, 600, 0, 900 * u);
      for (const [f, dir, arm] of [[x, 'x', Math.abs(u) - 0.2], [y, 'y', 1.5 * Math.abs(u) - 0.2]] as const) {
        const r = faceReading(f, p, dir, 0.4);
        expect(r.mu / (600 * arm), `${dir} ${u}`).toBeGreaterThan(0.97);
        expect(r.mu / (600 * arm), `${dir} ${u}`).toBeLessThan(1.001);
        expect(r.vu / 600, `${dir} ${u}`).toBeCloseTo(1, 6);
      }
      expect(faceReading(x, p, 'y', 0.4).vu / 600).toBeCloseTo((1.5 - 0.2 - 0.4) / 3, 6);
    }
    expect(pressureField(2, 3, 600, 600 * 0.9001, 0).qMax / pressureField(2, 3, 600, 600 * 0.8999, 0).qMax).toBeCloseTo(1, 2);
  });

  it('a corner in contact narrower than any grid still answers the whole load', () => {
    const p = { B: 2, L: 2, xc: 0, yc: 0, b: 0.4, h: 0.4 };
    for (const [ux, uy] of [[0.6, 0.995], [0.985, 0.985], [0.99, 0.99], [0.999, 0.999]] as const) for (const [dir, u] of [['x', ux], ['y', uy]] as const) {
      const r = faceReading(pressureField(2, 2, 600, 600 * ux, 600 * uy), p, dir, 0.4);
      expect(r.mu / (600 * (u - 0.2)), `${dir} ${ux} ${uy}`).toBeGreaterThan(0.97);
      expect(r.vu / 600, `${dir} ${ux} ${uy}`).toBeGreaterThan(u > 0.9 ? 0.999 : 0.45);
    }
  });

  it('counts a weight where it stands, and still answers the load alone', () => {
    const f = netField(6, 4, 100, 700, 0, 230, { my: 90, mx: 0 }), r = sum(f, 6, 4);
    expect(r.N).toBeCloseTo(100, 0);
    expect(r.M / 700).toBeCloseTo(1, 2);
    expect(netField(6, 4, 100, 850, 0, 207, { my: 0, mx: 0 }).overturns).toBe(false);
    expect(netField(6, 4, 100, 850, 0, 207, { my: 90, mx: 0 }).overturns).toBe(true);
  });

  it('a band leans with the base: in a line while that stays seated, on its pressed edge where they lift together', () => {
    const at = (lean: number) => bandAcross(300, 900, 5.5, 0, 0.2, 0.4, 30, lean);
    expect(at(0).mu).toBeCloseTo(at(SEATED).mu, 6);
    const e = 0.97 * 2.75, held = 900 / e - 300, contact = 3 * (2.75 - e), arm = 2.75 - 0.2 - contact / 3;
    expect(at(0.97).mu / ((300 + held) * arm - (held / 5.5) * 2.55 ** 2 / 2)).toBeCloseTo(1, 2);
    expect(at(0.97).mu / at(SEATED).mu).toBeGreaterThan(1.25);
    expect(at(0.97).top).toBeCloseTo((held / 5.5) * 2.55 ** 2 / 2, 0);
    for (let k = 1; k < 12; k++) expect(at(SEATED + (k * (0.97 - SEATED)) / 12).mu).toBeGreaterThanOrEqual(at(SEATED + ((k - 1) * (0.97 - SEATED)) / 12).mu - 1e-6);
  });

  it('a band pressed on a sliver of its edge still answers its whole load', () => {
    const cols = [{ x: 0, y: 0, b: 0.4, h: 0.4, N: 600, w: 0 }] as never;
    for (const u of [0.95, 0.99, 0.999, 0.9999]) for (const side of [1, -1]) {
      const r = bandAcross(600, side * 600 * u, 2, 0, 0.2, 0.4, 0, null);
      expect(r.mu / (600 * (u - 0.2)), `${side * u}`).toBeCloseTo(1, 2);
      expect(r.vu / 600, `${side * u}`).toBeCloseTo(1, 6);
      expect(bandReading({ B: 2, L: 1 }, 'x', -0.5, 0.5, [{ ...(cols as never as object[])[0], w: side * 600 * u }] as never, 0.4).vu / 600, `${side * u}`).toBeCloseTo(1, 2);
    }
    const leaning = [0.99, 0.999, 0.9999].map((lean) => bandAcross(300, 900, 5.5, 0, 0.2, 0.4, 30, lean).mu);
    expect(leaning[2]! / leaning[0]!).toBeCloseTo(1, 1);
  });

  it('gives each column its length of the base', () => {
    expect(reachesAlong([-1, 3], 10)).toEqual([6, 4]);
    expect(reachesAlong([4, 0, -4], 10)).toEqual([3, 4, 3]);
    expect(reachesAlong([1, 1], 4).reduce((a, b) => a + b)).toBeCloseTo(4, 9);
  });

  it('a band past its own weight is held by its neighbours only where the base stands', () => {
    const r = sum(stripField(4, 1, 100, 500, 0, SEATED), 4, 1);
    expect(r.N).toBeCloseTo(100, 6);
    expect(r.M).toBeCloseTo(500, 1);
    const cols = [{ demand: {} as never, x: 0, y: 0, b: 0.4, h: 0.4, anchor: [0, 0] as [number, number], N: 100, w: 500 }];
    const held = bandReading({ B: 4, L: 8 }, 'x', -1, 1, cols, 0.5, 0, SEATED);
    const q = (x: number) => 25 + (12 * 500 * x) / 64;
    let mu = 0;
    for (let k = 0; k < 4000; k++) { const x = 0.2 + ((k + 0.5) * 1.8) / 4000; mu += q(x) * (x - 0.2) * (1.8 / 4000); }
    expect(held.mBottom).toBeGreaterThan(mu * 0.99);
    expect(held.mTop).toBeGreaterThan(0);
    expect(bandReading({ B: 4, L: 8 }, 'x', -1, 1, cols, 0.5).qMax).toBe(Infinity);
    expect(bandAcross(100, 500, 4, 0, 0.2, 0.5, 0, SEATED).mu).toBeCloseTo(mu, 1);
    expect(bandAcross(100, 500, 4, 0, 0.2, 0.5, 0, null).mu).toBe(0);
  });
});
