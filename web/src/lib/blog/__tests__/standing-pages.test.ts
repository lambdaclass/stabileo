import { buildFeatures } from '../../../../config/public-features.mjs';
import { describe, it, expect } from 'vitest';
import { cirsocPage } from '../pages/cirsoc';
import { STANDING_PAGES, findStandingPage } from '../pages';
import { STANDING_PAGE_PATHS, isStandingPagePath } from '../pages/paths';
import { findPost } from '..';
import { PUBLIC_LOCALES } from '../../i18n/offered';
import { PRICING, OBSOLETE_PRICING } from '../../../../e2e/pricing-contract';
import { isValidationModelId } from '../../templates/validation';
import { isLearnModelId } from '../../learn';
import { getFixture } from '../../templates/fixture-index';
import { staadProAlternativePage } from '../pages/staad-pro-alternative';

const LOCALES = (Object.keys(cirsocPage.i18n) as (keyof typeof cirsocPage.i18n)[]).filter((l) => cirsocPage.i18n[l]);

describe('the CIRSOC page', () => {
  it('says the same in every language: same blocks, same table rows, same questions', () => {
    const shape = (l: (typeof LOCALES)[number]) =>
      cirsocPage.i18n[l]!.blocks.map((b) =>
        b.k === 'table' ? `table:${b.head.length}x${b.rows.length}` : b.k === 'ul' ? `ul:${b.items.length}` : b.k === 'link' ? `link:${b.slug}` : b.k,
      );
    for (const l of LOCALES) {
      expect(shape(l), l).toEqual(shape('en'));
      expect(cirsocPage.i18n[l]!.faq.length, l).toBe(cirsocPage.i18n.en.faq.length);
    }
  });

  it('has a description a search result shows whole, and a lead and FAQ with text', () => {
    for (const l of LOCALES) {
      const b = cirsocPage.i18n[l]!;
      expect(b.description.length, l).toBeLessThanOrEqual(160);
      expect(b.lead.trim().length, l).toBeGreaterThan(100);
      for (const f of b.faq) expect(f.q.trim() && f.a.trim(), l).toBeTruthy();
    }
  });

  it('links only to posts that exist', () => {
    for (const l of LOCALES) {
      for (const b of cirsocPage.i18n[l]!.blocks) if (b.k === 'link') expect(findPost(b.slug), b.slug).toBeTruthy();
    }
  });

  it('keeps steel labelled experimental and names the CIRSOC 201 editions, in every language', () => {
    const experimental: Record<string, RegExp> = { de: /experimentell/i, fr: /expérimental/i, tr: /deneysel/i, hu: /kísérleti/i, it: /sperimentale/i, zh: /试验/, nl: /experimenteel/i, ru: /экспериментальн/i, id: /eksperimental/i, ja: /試験的/, vi: /thử nghiệm/i, ko: /실험적/, pl: /eksperymentaln/i };
    for (const l of LOCALES) {
      const text = JSON.stringify(cirsocPage.i18n[l]);
      expect(text).toMatch(experimental[l] ?? /experimental/);
      expect(text).toMatch(/2025/);
      expect(text).toMatch(/2005/); // the edition the engine is compared with, and selectable for older projects
    }
  });
});

describe('every standing page', () => {
  for (const page of STANDING_PAGES) {
    it(`${page.path}: same structure in every language, descriptions that fit, links that exist`, () => {
      const shape = (l: (typeof LOCALES)[number]) =>
        page.i18n[l]!.blocks.map((b) =>
          b.k === 'table' ? `table:${b.head.length}x${b.rows.length}` : b.k === 'ul' || b.k === 'ol' ? `${b.k}:${b.items.length}` : b.k === 'link' ? `link:${b.slug}` : b.k === 'ext' ? `ext:${b.href.replace('/docs/guide/es/', '/docs/guide/en/')}` : b.k === 'img' ? `img:${b.base}` : b.k === 'app' ? `app:${b.mode ?? 'basic'}:${b.query}` : b.k,
        );
      for (const l of LOCALES.filter((code) => page.i18n[code])) {
        expect(shape(l), l).toEqual(shape('en'));
        expect(page.i18n[l]!.faq.length, l).toBe(page.i18n.en.faq.length);
        expect(page.i18n[l]!.description.length, `${l} description`).toBeLessThanOrEqual(160);
        for (const b of page.i18n[l]!.blocks) if (b.k === 'link') expect(b.slug.startsWith('/') ? findStandingPage(b.slug) : findPost(b.slug), b.slug).toBeTruthy();
      }
    });
  }
});

describe('links that open the editor', () => {
  const opened = (page: (typeof STANDING_PAGES)[number], l: (typeof LOCALES)[number]) =>
    page.i18n[l]!.blocks.flatMap((b) => (b.k === 'app' ? [{ mode: b.mode ?? 'basic', id: new URLSearchParams(b.query).get('example') ?? '' }] : []));

  for (const page of STANDING_PAGES) {
    it(`${page.path}: every one names a model the app loads`, () => {
      for (const l of LOCALES.filter((code) => page.i18n[code])) {
        for (const { mode, id } of opened(page, l)) {
          expect(isLearnModelId(id) || (mode === 'pro' && isValidationModelId(id)) || !!getFixture(id), `${l}: ${id}`).toBe(true);
        }
      }
    });
  }

  it('the STAAD.Pro page opens the four samples it compares, and not the shell or crane models it does not', () => {
    for (const l of LOCALES.filter((code) => staadProAlternativePage.i18n[code])) {
      expect(opened(staadProAlternativePage, l), l).toEqual(['validation-06', 'validation-02', 'validation-07', 'validation-05'].map((id) => ({ mode: 'pro', id })));
    }
  });
});

// Exercise the same independent pricing contract without requiring a browser.
describe('comparison-page pricing policy', () => {
  for (const path of ['/sap2000-alternative', '/cirsoc']) {
    for (const locale of PUBLIC_LOCALES) {
      it(`${path} in ${locale} states the policy and has no obsolete exemptions`, () => {
        const page = STANDING_PAGES.find((entry) => entry.path === path)!;
        const body = page.i18n[locale];
        expect(body).toBeDefined();
        expect(body!.faq.map(({ a }) => a)).toContain(PRICING[locale].intro);
        expect(JSON.stringify(body)).not.toMatch(OBSOLETE_PRICING[locale]);
      });
    }
  }
});

describe('the obsolete-pricing patterns', () => {
  const removed = {
    en: ['Code design is free while it is in development.'],
    es: ['El diseño normativo es gratis mientras esté en desarrollo.', 'gratis para las universidades públicas'],
    pt: ['é grátis enquanto o módulo de dimensionamento estiver em desenvolvimento.'],
    de: ['Die normgemäße Bemessung ist kostenlos, solange sie in Entwicklung ist.', 'noch in Entwicklung und bleibt so lange kostenlos.'],
    fr: ["Le dimensionnement réglementaire est gratuit tant qu'il est en développement.", 'reste gratuit tant que le module de dimensionnement est en développement.'],
    tr: ['geliştirilmesine katkıda bulunanlar için ücretsiz kalır.'],
  } satisfies Partial<Record<keyof typeof OBSOLETE_PRICING, string[]>>;
  for (const [locale, texts] of Object.entries(removed) as [keyof typeof removed, string[]][]) {
    it(`catch the removed ${locale} copy`, () => {
      for (const text of texts) expect(text).toMatch(OBSOLETE_PRICING[locale]);
    });
  }
});

describe('the usage-data page', () => {
  it('tells every reader what the same setting records linked to the account, and for how long', () => {
    const page = findStandingPage('/usage-data')!;
    const shape = (body: NonNullable<typeof page.i18n.en>) => body.blocks.map((b) => (b.k === 'ul' ? `ul:${b.items.length}` : b.k));
    const bodies = Object.entries(page.i18n).filter(([, body]) => body);
    expect(bodies.map(([locale]) => locale)).toEqual(expect.arrayContaining(PUBLIC_LOCALES as unknown as string[]));
    for (const [locale, body] of bodies) expect(shape(body!), locale).toEqual(shape(page.i18n.en!));
    expect(JSON.stringify(page.i18n.en!.blocks)).toMatch(
      /linked to the account, the days you use the application, your first analysis, your first save, your first export and the first tutorial you finish.*kept for as long as the account exists\. The privacy policy describes them in detail\. Ad platforms receive data only if you accept advertising cookies/,
    );
  });
});

describe('the standing page paths', () => {
  it('name exactly the standing pages, so the public router needs no page content', () => {
    const { accounts } = buildFeatures();
    const legal = ['/terms', '/privacy', '/usage-data'];
    expect([...STANDING_PAGE_PATHS]).toEqual(STANDING_PAGES.map(page => page.path).filter(path => accounts || !legal.includes(path)));
  });

  it('match with or without a trailing slash, and nothing else', () => {
    expect(isStandingPagePath('/cirsoc/')).toBe(true);
    expect(isStandingPagePath('/changelog')).toBe(true);
    expect(isStandingPagePath('/cirsoc/extra')).toBe(false);
  });
});

it.each(['tutto è gratuito', 'tutto gratuito'])('known wrong result: #2595 — catches obsolete Italian pricing "%s"', text => {
  expect(text).toMatch(OBSOLETE_PRICING.it);
  expect(PRICING.it.intro).not.toMatch(OBSOLETE_PRICING.it);
});
