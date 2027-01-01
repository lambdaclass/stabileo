/** A 90° hook that does not fit a base's thickness: the line that fails says so. A bar bent on 6db with 12db past the bend stands 3db + db + 12db = 16db tall. */
import { describe, it, expect } from 'vitest';
import { CIRSOC_FOOTING_ANCHORAGE as an, rulesFor } from '../codes';
import { anchorageText, layerAnchorage } from '../footing-mesh';
import { groupDemand } from '../footing-choice';
import { makeFmt } from '../format';
import type { FootingAction, FootingAdopted, FootingContext, FootingDemand, FootingGroup, FootingRow, PileSpec } from '../footing-types';

const fmt = makeFmt('.');
const run = rulesFor('cirsoc201-2025').footingRow;
const bars = { count: 8, dia: 16, tension: false };
const cover = 0.05;
const ctx: FootingContext = { fc: 25, fy: 420, cover, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: bars, second: { columnBars: bars } };
const act = (combo: string, N: number, My = 0): FootingAction => ({ combo, N, Mx: 0, My, Vx: 0, Vy: 0, dead: { least: 0.9, most: 0.9 } });
const column = (n: number, x: number, N: number, combos: FootingAction[] = []): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4, storey: 3 },
  service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [act('U', 1.4 * N), ...combos], soil: { name: 'S', allowable: 200 },
});
const of = (r: FootingRow, label: string) => r.verifications.filter((v) => v.label === `rcSheets.v.${label}`);
const tall = (dia: number) => `12db + r ${fmt(1.6 * dia, 1)} cm`;
const room = (h: number, c = cover) => `h − 2c ${fmt((h - 2 * c) * 100, 1)} cm`;

describe('a hook taller than the base leaves room for', () => {
  it('is 16db against the thickness less both covers, and nothing is said of one that fits', () => {
    const mat = { fc: 25, fy: 420 }, m = { dia: 16, spacing: 0.15 }, reach = an.ldh(mat, 16) + cover + 0.01;
    const short = layerAnchorage(an, mat, m, 0.35, cover, reach), deep = layerAnchorage(an, mat, m, 0.36, cover, reach);
    expect(short).toMatchObject({ hooked: true, ok: false });
    expect(short.tall!.height).toBeCloseTo(0.256, 9);
    expect(short.tall!.room).toBeCloseTo(0.25, 9);
    expect(deep).toMatchObject({ hooked: true, ok: true });
    expect(deep.tall).toBeUndefined();
    expect(anchorageText(deep, 'ldh', fmt)).toEqual({ demand: `ldh ${fmt(deep.ld * 100, 1)} cm`, capacity: `${fmt(deep.available * 100, 1)} cm` });
    expect(anchorageText({ ...deep, available: Infinity }, 'ldh', fmt).capacity).toBe('—');
  });

  it('shows on an isolated footing\'s line and in its memo', () => {
    const at = (h: number): FootingAdopted => ({ B: 1.2, L: 1.2, h, ex: 0, ey: 0, x: { dia: 16, spacing: 0.15 }, y: { dia: 16, spacing: 0.15 }, dowels: { count: 8, dia: 16 } });
    const r = run(column(1, 0, 150), ctx, at(0.35), fmt)!, held = run(column(1, 0, 150), ctx, at(0.5), fmt)!;
    for (const X of ['X', 'Y']) {
      const [line] = of(r, `footAnchor${X}`), k = X === 'X' ? r.x! : r.y!;
      expect(k.anchorage.ld).toBeLessThan(k.anchorage.available);
      expect(line).toMatchObject({ ok: false, demand: `ldh ${fmt(k.anchorage.ld * 100, 1)} cm · ${tall(16)}`, capacity: `${fmt(k.anchorage.available * 100, 1)} cm · ${room(0.35)}` });
      expect(of(held, `footAnchor${X}`)[0]).toMatchObject({ ok: true, demand: expect.not.stringContaining('12db') });
    }
    const memo = (x: FootingRow) => x.steps.flatMap((g) => g.steps).find((s) => s.label === 'rcSheets.s.footAnchorX')!;
    expect(memo(r)).toMatchObject({ ok: false, formula: 'ldh ≤ v − c; 12db + r ≤ h − 2c', value: expect.stringContaining('; 25.6 > 25.0 cm') });
    expect(memo(held)).toMatchObject({ ok: true, formula: 'ldh ≤ v − c' });
  });

  it('shows on the top bars of a side that lifts', () => {
    const far: FootingDemand = { ...column(1, 0, 300, [act('0.9D+E', 60, 160)]), founding: -1.5 };
    const at = (h: number) => run(far, ctx, { B: 3, L: 3, h, ex: -1, ey: 0, x: { dia: 12, spacing: 0.1 }, y: { dia: 12, spacing: 0.1 }, tops: { x: { dia: 25, spacing: 0.3 } }, dowels: { count: 8, dia: 16 } }, fmt)!;
    const [line] = of(at(0.35), 'footTopAnchor');
    expect(line).toMatchObject({ ok: false, demand: expect.stringContaining(tall(25)), capacity: expect.stringContaining(room(0.35)) });
    expect(of(at(0.55), 'footTopAnchor')[0]).toMatchObject({ ok: true, demand: expect.not.stringContaining('12db') });
  });

  it('shows on both meshes of a combined footing', () => {
    const pair: FootingDemand = { ...column(1, 0, 400), column: { b: 0.3, h: 0.3 }, carried: { ...column(2, 1.2, 600), column: { b: 0.3, h: 0.3 } } };
    const at = (h: number) => run(pair, ctx, { B: 1.9, L: 1.6, h, ex: 0.6, ey: 0, x: { dia: 20, spacing: 0.15 }, y: { dia: 25, spacing: 0.2 }, top: { dia: 25, spacing: 0.15 } } as FootingAdopted, fmt)!;
    const r = at(0.35);
    expect(of(r, 'footTopAnchor')[0]).toMatchObject({ ok: false, demand: expect.stringContaining(tall(25)), capacity: expect.stringContaining(room(0.35)) });
    expect(of(r, 'footAnchorY')[0]).toMatchObject({ ok: false, demand: expect.stringContaining(tall(25)), capacity: expect.stringContaining(room(0.35)) });
    expect(of(at(0.6), 'footTopAnchor')[0]!.demand).not.toContain('12db');
  });

  it('shows on a strip\'s bars', () => {
    const strip: FootingGroup = { kind: 'strip', members: [column(1, 0, 300), column(2, 2, 300), column(3, 4, 300)], axis: 'x', reason: 'overlap' };
    const mesh = { dia: 16, spacing: 0.15 }, start = run(groupDemand(strip), ctx, undefined, fmt)!.adopted;
    const at = (h: number) => run(groupDemand(strip), ctx, { ...start, h, x: mesh, y: mesh, ...(start.tops ? { tops: { x: mesh, y: mesh } } : {}), extra: [] }, fmt)!;
    expect(of(at(0.35), 'footGroupAnchor')[0]).toMatchObject({ ok: false, demand: expect.stringContaining(tall(16)), capacity: expect.stringContaining(room(0.35)) });
    expect(of(at(0.36), 'footGroupAnchor')[0]!.demand).not.toContain('12db');
  });

  it('shows on a pile cap\'s bars', () => {
    const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };
    const d: FootingDemand = { ...column(1, 0, 700), column: { b: 0.5, h: 0.5 }, piles: spec };
    const start = run(d, ctx, undefined, fmt)!, dia = 25, m = { dia, spacing: 0.1 };
    const at = (h: number) => run(d, ctx, { ...start.adopted, B: 4, L: 4, h, x: m, y: m }, fmt)!;
    const h = 2 * start.cover + 0.4, line = of(at(h - 0.01), 'footAnchorX')[0]!;
    expect(line).toMatchObject({ ok: false, demand: expect.stringContaining(tall(dia)), capacity: expect.stringContaining(room(h - 0.01, start.cover)) });
    expect(of(at(h + 0.01), 'footAnchorX')[0]!.demand).not.toContain('12db');
  });
});
