import { describe, it, expect } from 'vitest';
import { CIRSOC_FOOTING_ANCHORAGE } from '../codes';
import { CIRSOC_ONE_WAY } from '../footing-design';
import { groupDemand } from '../footing-choice';
import { groupRow } from '../footing-group-row';
import { placeMembers } from '../footing-group';
import { scheduleElements } from '../schedule/pieces';
import type { FootingAdopted, FootingContext, FootingDemand, FootingGroup } from '../footing-types';

const fmt = (v: number, d = 2) => v.toFixed(d);
const code = { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE };
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] };

const member = (n: number, x: number, y: number, b: number, h: number): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y, z: 0 }, column: { b, h },
  service: { combo: 'D + L', N: 600, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 840, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 200 },
});

const members = [member(1, 0, 0, 0.4, 0.4), member(2, 4, 0.7, 2.7, 2.8), member(3, 8, 0, 0.4, 0.4)];
const g: FootingGroup = { kind: 'strip', members, axis: 'x', reason: 'overlap' };
const d = groupDemand(g);
const mesh = { dia: 12, spacing: 0.15 };

const outside = (a: Pick<FootingAdopted, 'B' | 'L' | 'ex' | 'ey'>) => Math.max(...placeMembers(g, a).map((p) => Math.max(Math.abs(p.x) + p.b / 2 - a.B / 2, Math.abs(p.y) + p.h / 2 - a.L / 2)));
const inside = (row: ReturnType<typeof groupRow>) => row!.verifications.filter((v) => v.label === 'rcSheets.v.footColumnInside');

describe.skip('known wrong result: #2670: a strip carries every column it holds inside its concrete', () => {
  it('proposes a strip under an off-axis core wide enough to hold the whole core', () => {
    const row = groupRow(d, ctx, undefined, fmt, code)!;
    expect(outside(row.adopted)).toBeLessThanOrEqual(1e-9);
    expect(inside(row).length).toBe(3);
    expect(inside(row).every((v) => v.ok)).toBe(true);
  });

  it('fails an adopted strip that leaves the core 1 mm outside its edge, and holds one flush with it', () => {
    const ey = 0.7;
    const flush: FootingAdopted = { B: 9, L: 2.8, h: 0.8, ex: 4, ey, x: mesh, y: mesh, columns: {} };
    expect(outside(flush)).toBeCloseTo(0, 9);
    const ok = groupRow(d, ctx, flush, fmt, code)!;
    expect(inside(ok).find((v) => v.demand === 'C2')!.ok).toBe(true);
    const past = groupRow(d, ctx, { ...flush, ey: ey - 0.001 }, fmt, code)!;
    const c2 = inside(past).find((v) => v.demand === 'C2')!;
    expect(c2.ok).toBe(false);
    expect(past.status).toBe('fail');
    expect(inside(past).filter((v) => v.demand !== 'C2').every((v) => v.ok)).toBe(true);
  });

  it('blocks only that footing\'s schedule when a dowel cannot keep its cover, without throwing', () => {
    const base = groupRow(d, ctx, undefined, fmt, code)!;
    const dw = Object.values(base.adopted.columns ?? {})[0];
    expect(dw).toBeDefined();
    const short: FootingAdopted = { ...base.adopted, L: 0.6, ey: 0.7 };
    const bad = { ...groupRow(d, ctx, short, fmt, code)!, key: 'footing:bad' };
    const good = groupRow(d, ctx, base.adopted, fmt, code)!;
    const rows = { line: [], column: [], slab: [], wall: [], footing: [bad, good] };
    const els = scheduleElements(rows as never, { code: 'cirsoc201-2025', slabCover: 0.02 });
    const b = els.find((e) => e.key === 'footing:bad')!, k = els.find((e) => e.key === good.key)!;
    expect(b.fabricationBlock).toBe('rcSheets.v.footDowelCover');
    expect(b.pieces.some((p) => p.kind === 'dowel')).toBe(false);
    expect(k.fabricationBlock).toBeUndefined();
    expect(k.pieces.some((p) => p.kind === 'dowel')).toBe(true);
  });
});
