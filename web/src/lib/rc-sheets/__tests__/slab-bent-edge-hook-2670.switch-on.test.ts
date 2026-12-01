import { describe, it, expect } from 'vitest';
import { makeFmt } from '../format';
import type { SlabDemand } from '../slab-row';
import { slabPlan, type PlanBeam } from '../slab-plan';
import { rulesFor } from '../codes';
import { standardHook } from '../../codes/cirsoc201/bar-geometry';
import type { SheetCode } from '../types';
import es from '../../i18n/locales/es';
import en from '../../i18n/locales/en';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import tr from '../../i18n/locales/tr';
import hu from '../../i18n/locales/hu';
import zh from '../../i18n/locales/zh';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.02, diameters: [6, 8, 10, 12, 16] };
const rules = rulesFor('cirsoc201-2025');
const demand: SlabDemand = {
  key: 'A', name: 'A', level: 'N1', lx: 5, ly: 5, h: 0.15, bounds: { x0: 0, x1: 5, y0: 0, y1: 5, z: 3 },
  m: { bottomX: { value: 8 }, bottomY: { value: 8 }, topX: { value: 6 }, topY: { value: 6 } },
};
const frame = (b: number): PlanBeam[] => [
  { x1: 0, y1: 0, x2: 5, y2: 0, b, kind: 'beam' }, { x1: 0, y1: 5, x2: 5, y2: 5, b, kind: 'beam' },
  { x1: 0, y1: 0, x2: 0, y2: 5, b, kind: 'beam' }, { x1: 5, y1: 0, x2: 5, y2: 5, b, kind: 'beam' },
];
const planOf = (b: number) => slabPlan('N1', [rules.slabRow(demand, ctx, undefined, f)], { level: 'N1', beams: frame(b), columns: [] }, { ...ctx, bent: true });

describe('bent bars hooked into an edge beam', () => {
  it('a bent bar hooked into an edge beam too narrow for its hook fails like a straight top bar', () => {
    const p = planOf(0.12);
    const bent = p.packages.filter((pk) => pk.kind === 'bent');
    expect(bent.length).toBeGreaterThan(0);
    for (const pk of bent) {
      expect(pk.anchor).toBeDefined();
      expect(pk.anchor!.available).toBeCloseTo(0.12 - ctx.cover, 9);
      expect(pk.anchor!.ok).toBe(pk.anchor!.needed <= pk.anchor!.available + 1e-9);
    }
    expect(bent.some((pk) => !pk.anchor!.ok)).toBe(true);
    expect(p.ok).toBe(false);
  });

  it('a bent bar hooked into an edge beam wide enough holds', () => {
    const p = planOf(0.8);
    const bent = p.packages.filter((pk) => pk.kind === 'bent');
    expect(bent.length).toBeGreaterThan(0);
    expect(bent.every((pk) => !pk.anchor || pk.anchor.needed <= pk.anchor.available + 1e-9)).toBe(true);
  });
});

const rise = (dia: number) => { const k = standardHook(dia, 90, 'longitudinal'); return k.centrelineRadius + k.extension; };
const planAt = (code: SheetCode, h: number) => {
  const r = rulesFor(code);
  return slabPlan('N1', [r.slabRow({ ...demand, h }, ctx, undefined, f)], { level: 'N1', beams: frame(0.8), columns: [] }, { ...ctx, bent: true }, r.slabPlan);
};

describe('#2670 a top bar hooked at a slab edge, its bend and tail against the slab depth', () => {
  it.skip('known wrong result: #2670: the rise of a 90° hook is its bend radius plus 12 db: Ø6 0.093 m, Ø8 0.124 m', () => {
    expect(rise(6)).toBeCloseTo(0.018 + 0.003 + 0.072, 9);
    expect(rise(8)).toBeCloseTo(0.024 + 0.004 + 0.096, 9);
  });

  it.skip('known wrong result: #2670: in a 12 cm slab the hook does not fit between the covers: the anchor is not verified and the plan fails', () => {
    const p = planAt('cirsoc201-2025', 0.12);
    const hooked = p.packages.filter((pk) => pk.anchor);
    expect(hooked.length).toBeGreaterThan(0);
    for (const pk of hooked) {
      expect(ctx.cover + pk.bars.dia / 2000 + rise(pk.bars.dia)).toBeGreaterThan(0.12 - ctx.cover);
      expect(pk.anchor!.hook).toBe(false);
      expect(pk.anchor!.ok).toBe(false);
    }
    expect(p.ok).toBe(false);
  });

  it.skip('known wrong result: #2670: in a 15 cm slab with Ø6 top bars the hook fits (0.116 m ≤ 0.13 m) and the anchor stands on ldh alone', () => {
    const hooked = planAt('cirsoc201-2025', 0.15).packages.filter((pk) => pk.anchor);
    expect(hooked.length).toBeGreaterThan(0);
    for (const pk of hooked) {
      expect(pk.bars.dia).toBe(6);
      expect(pk.anchor!.hook).toBe(true);
      expect(pk.anchor!.ok).toBe(pk.anchor!.needed <= pk.anchor!.available + 1e-9);
    }
  });

  it.skip('known wrong result: #2670: in a 40 cm slab every hook fits and the edge anchors hold (negative)', () => {
    const p = planAt('cirsoc201-2025', 0.4);
    const hooked = p.packages.filter((pk) => pk.anchor);
    expect(hooked.length).toBeGreaterThan(0);
    for (const pk of hooked) expect([pk.anchor!.hook, ctx.cover + pk.bars.dia / 2000 + rise(pk.bars.dia) <= 0.4 - ctx.cover]).toEqual([true, true]);
  });

  it.skip.each(['en1992-1-1', 'ts500-2000'] as const)('known wrong result: #2670: %s: a hook the plan cannot check against the depth is not verified', (code) => {
    const hooked = planAt(code, 0.4).packages.filter((pk) => pk.anchor);
    expect(hooked.length).toBeGreaterThan(0);
    expect(hooked.every((pk) => !pk.anchor!.hook && !pk.anchor!.ok)).toBe(true);
  });

  it.skip('known wrong result: #2670: the note reads in every offered locale', () => {
    for (const [l, dict] of Object.entries({ es, en, pt, de, fr, tr, hu, zh } as Record<string, Record<string, string>>)) expect(dict['rcSheets.planFig.hookUnchecked'], l).toContain('{mark}');
  });
});
