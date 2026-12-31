import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pricingAnswer } from '../../../../e2e/pricing-contract';
import { PUBLIC_LOCALES } from '../../i18n/offered';
import { SHEET_CODES } from '../../rc-sheets/types';
import { findStandingPage } from '../pages';
import type { Block } from '../types';
import { SCREENSHOTS, webpSize } from './screenshot-files';

const cypecadAlternativePage = findStandingPage('/cypecad-alternative')!;
const LOCALES = (Object.keys(cypecadAlternativePage.i18n) as (keyof typeof cypecadAlternativePage.i18n)[]).filter((l) => cypecadAlternativePage.i18n[l]);
const blocks = (l: (typeof LOCALES)[number]) => cypecadAlternativePage.i18n[l]!.blocks;
const of = <K extends Block['k']>(l: (typeof LOCALES)[number], k: K) => blocks(l).filter((b): b is Extract<Block, { k: K }> => b.k === k);
const loads = () => of('en', 'table')[1].rows;
const value = (cell: string) => Number(cell.replace(/,/g, ''));

describe('the CYPECAD page', () => {
  it('shows screenshots that are committed at both widths, in both formats, at the size it declares', () => {
    for (const l of LOCALES) {
      for (const img of of(l, 'img')) {
        for (const w of [800, 1600]) for (const ext of ['avif', 'webp']) expect(existsSync(`${SCREENSHOTS}${img.base}-${w}.${ext}`), `${img.base}-${w}.${ext}`).toBe(true);
        expect(webpSize(`${SCREENSHOTS}${img.base}-1600.webp`), img.base).toEqual([img.w, img.h]);
        expect(img.alt.trim().length, `${l} ${img.base}`).toBeGreaterThan(30);
        expect(img.caption.trim(), `${l} ${img.base}`).not.toBe('');
      }
      expect(of(l, 'img').map((b) => b.base.replace(/-(es|en)$/, '')), l).toEqual(of('en', 'img').map((b) => b.base.replace(/-(es|en)$/, '')));
    }
  });

  it('describes the screenshots in the language of the page', () => {
    for (const l of LOCALES.filter((code) => code !== 'en')) of(l, 'img').forEach((b, i) => expect(b.alt, l).not.toBe(of('en', 'img')[i].alt));
  });

  it('quotes the same table figures in every language', () => {
    const digits = (l: (typeof LOCALES)[number]) => of(l, 'table').map((t) => t.rows.map((r) => r.map((c) => c.replace(/Ø/g, '').replace(/\D+/g, ' ').trim())));
    for (const l of LOCALES) expect(digits(l), l).toEqual(digits('en'));
  });

  it('gives the same number of exported sheets at the top and where it describes them', () => {
    const inA1 = /(?<![A\d])(\d+)[^\d,.:;、A]{0,12}A1(?!\d)|A1[^\d,.:;、A]{0,8}(\d+)/g;
    for (const l of LOCALES) {
      const described = of(l, 'p').flatMap((b) => [...b.t.matchAll(inA1)].map((m) => m[1] ?? m[2]));
      expect(described, l).toHaveLength(1);
      expect(cypecadAlternativePage.i18n[l]!.lead.match(/\d+/g), l).toContain(described[0]);
    }
  });

  it('is translated into every language of the site', () => {
    expect([...LOCALES].sort()).toEqual([...PUBLIC_LOCALES].sort());
  });

  it('has a hand calculation that gives each load, and loads that add up to the reactions', () => {
    const product = (term: string) => term.split('×').reduce((p, f) => p * parseFloat(f), 1);
    const rows = loads();
    for (const [name, calculation, kN] of rows) {
      if (!calculation || name === 'Stairs') continue;
      expect(calculation.split('+').reduce((s, term) => s + product(term), 0), name).toBeCloseTo(value(kN), 2);
    }
    const total = rows.findIndex(([name]) => name === 'Total dead load');
    expect(rows.slice(0, total).reduce((s, r) => s + value(r[2]), 0)).toBeCloseTo(value(rows[total][2]), 2);
  });

  it('names as checked against worked examples only the codes the sheets mark so', () => {
    const validated = Object.values(SHEET_CODES).filter((c) => c.maturity === 'validated').map((c) => c.country).sort();
    expect(validated).toEqual(['AR', 'IN']);
    for (const l of LOCALES) expect(of(l, 'p').some((b) => /CIRSOC 201/.test(b.t) && /IS 456/.test(b.t)), l).toBe(true);
  });

  it('states the testing notice, the public list of open errors and the pricing policy', () => {
    for (const l of LOCALES) {
      expect(of(l, 'ext').map((b) => b.href), l).toEqual(['https://github.com/lambdaclass/stabileo/blob/main/docs/under-audit.md']);
      expect(cypecadAlternativePage.i18n[l]!.faq.map((f) => f.a), l).toContain(pricingAnswer(l));
    }
  });
});
