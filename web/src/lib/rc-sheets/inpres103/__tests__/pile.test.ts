/** Piles to 6.6.2: their steel, and the hoops from their head down. */
import { describe, expect, it } from 'vitest';
import { DUCTILITIES_103, EDITIONS_103, type Settings103 } from '../../../codes/inpres103/basis';
import { barArea } from '../../bars';
import { rulesFor } from '../../codes';
import { pileDetail, pileHoopText } from '../../pile-cap-detail';
import { PILE_COVER, pileBars } from '../../pile-cap';
import type { FootingRow } from '../../footing-types';
import { pileChecks103, pileHoops103, pileSteel103, type Pile103 } from '../pile';

const S: Settings103 = { edition: '2021', ductility: 'full', mechanism: 'beams' };
const fmt = (v: number, d = 2) => v.toFixed(d);
const pile = (o: Partial<Pile103> = {}): Pile103 => ({ D: 0.5, cover: PILE_COVER, pu: 400, fc: 25, fy: 420, settings: S, ...o });
const bad = (p: Pile103, a: ReturnType<typeof pileBars>) => pileChecks103(p, { bars: a, hoop: a.hoop }, fmt).filter((c) => !c.ok).map((c) => c.label);
const made = (p: Pile103) => pileBars(p.D, p.pu, { fc: p.fc, fy: p.fy } as never, 0, p.settings);

describe('piles under INPRES-CIRSOC 103 Parte II', () => {
  it('verify as proposed, for every size, load, edition and ductility the sheets offer', () => {
    for (const edition of EDITIONS_103) for (const ductility of DUCTILITIES_103) for (const D of [0.4, 0.5, 0.6, 0.8, 1]) for (const share of [0, 0.1, 0.25]) for (const fc of [25, 35]) {
      const p = pile({ D, fc, pu: share * fc * 1000 * Math.PI * D * D / 4, settings: { ...S, edition, ductility } });
      expect(bad(p, made(p)), `${edition} ${ductility} D${D} ${share} ${fc}`).toEqual([]);
    }
  });

  it('hold the least steel of 6.6.2.1, by hand', () => {
    const least = pileSteel103({ D: 0.5, fy: 420, settings: S }).least;
    expect(least).toBeCloseTo((2.4 / 420) * Math.PI * 0.25 * 0.25 * 1e4, 9);
    const p = pile(), a = made(p);
    expect(a.count * barArea(a.dia)).toBeGreaterThanOrEqual(least);
    expect(bad(p, { ...a, count: 6 })).toContain('rcSheets.inpres.v.pileSteel');
  });

  it('close their hoops at the head and open them further down', () => {
    const p = pile({ pu: 1200 }), { hoop } = made(p), [head, next] = hoop.zones!;
    expect(hoop.zones).toHaveLength(2);
    expect(head!.spacing).toBeLessThanOrEqual(next!.spacing);
    expect(next!.spacing).toBeLessThanOrEqual(hoop.spacing);
    expect(head!.length).toBeGreaterThanOrEqual(0.5);
    expect(next!.length).toBeGreaterThanOrEqual(1.5);
  });

  it('read hoops of one spacing against the head, and a zone cut short against what follows it', () => {
    const p = pile(), a = made(p), [head, next] = a.hoop.zones!;
    expect(bad(p, { ...a, hoop: { dia: a.hoop.dia, spacing: a.hoop.spacing } })).toContain('rcSheets.inpres.v.pileHead');
    expect(bad(p, { ...a, hoop: { ...a.hoop, zones: [{ ...head!, length: head!.length / 2 }, { ...next!, length: next!.length + head!.length / 2 }] } })).toEqual(['rcSheets.inpres.v.pileHead']);
    expect(bad(p, { ...a, hoop: { ...a.hoop, zones: undefined, spacing: head!.spacing } })).toEqual([]);
  });

  it('need closer hoops the more they are pressed', () => {
    const at = (pu: number) => { const { hoop } = made(pile({ pu, D: 0.6 })); return barArea(hoop.dia) / hoop.zones![0]!.spacing; };
    expect(at(3000)).toBeGreaterThanOrEqual(at(300));
  });

  it('refuse a core too small to carry the load by itself', () => {
    const p = pile({ D: 0.4, pu: 5000 }), a = made(p);
    expect(bad(p, a)).toContain('rcSheets.inpres.v.pileCore');
  });

  it('keep the hoops of the other codes at one spacing', () => {
    expect(pileBars(0.5, 400, { fc: 25, fy: 420 } as never).hoop.zones).toBeUndefined();
  });

  it('never propose hoops thinner than the pile already had', () => {
    const p = pile(), a = made(p);
    expect(pileHoops103(p, a, { dia: 10, spacing: 0.2 }).dia).toBeGreaterThanOrEqual(10);
  });
});

describe('the hoops drawn down a pile', () => {
  const hoop = { dia: 8, spacing: 0.3, zones: [{ length: 0.5, spacing: 0.1 }, { length: 1.5, spacing: 0.15 }] };
  const levels = (h: typeof hoop | { dia: number; spacing: number }) => pileDetail({ cover: 0.075, cap: { topCover: 0.05 }, adopted: { h: 0.6, x: { dia: 12 }, y: { dia: 12 }, piles: { diameter: 0.5, length: 6, at: [[0, 0]], bars: { count: 10, dia: 12 }, hoop: h } } } as unknown as FootingRow, rulesFor('cirsoc201-2025').bends)!.hoop.zs;

  it('are written with each stretch and its length', () => {
    expect(pileHoopText(hoop, fmt)).toBe('eØ8 c/10 (0.50 m) · c/15 (1.50 m) · c/30');
    expect(pileHoopText({ dia: 8, spacing: 0.125 }, fmt)).toBe('eØ8 c/12.5');
  });

  it('stand no further apart than their stretch lets them, down to the tip', () => {
    const zs = levels(hoop), gaps = zs.slice(1).map((z, i) => ({ from: zs[i]!, gap: zs[i]! - z }));
    for (const g of gaps) expect(g.gap, `at ${g.from}`).toBeCloseTo(g.from > -0.5 + 1e-9 ? 0.1 : g.from > -2 + 1e-9 ? 0.15 : 0.3, 9);
    expect(zs[zs.length - 1]! - (-6 + PILE_COVER)).toBeLessThan(0.3);
  });

  it('stay as they were where a pile has one spacing', () => {
    const zs = levels({ dia: 8, spacing: 0.2 }), top = zs[0]!, bottom = -6 + PILE_COVER + 0.004;
    expect(zs).toHaveLength(Math.floor((top - bottom) / 0.2 + 1e-9) + 1);
    zs.forEach((z, k) => expect(z).toBeCloseTo(top - k * 0.2, 9));
  });
});
