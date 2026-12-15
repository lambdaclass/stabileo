import { buildFeatures } from '../../../../config/public-features.mjs';
import { PUBLIC_LOCALES } from '../../i18n/offered';
import { describe, expect, it, vi } from 'vitest';
import { findPost, type Block } from '..';


const research = buildFeatures().research;
const reviewedLocales = ['de', 'fr', 'tr', ...(research ? ['hu' as const] : [])] as const;

function safetyTokens(text: string, locale: string): string[] {
  const grouping = new Intl.NumberFormat(locale).format(10000).charAt(2);
  const pattern = new RegExp(`\\b\\d{1,3}(?:${grouping === '.' ? '\\.' : grouping}\\d{3})+\\b`, 'g');
  const normalized = text.replace(pattern, (count) => count.split(grouping).join(''));
  return (normalized.match(/SA-\d{4}-\d{3}|#\d+|\d+(?:\.\d+){2,}|(?:(?<![\p{L}\p{N}_])[+−-])?\d+(?:[.,]\d+)?(?:\s*(?:[kMGTmunµμ]?(?:Hz|rad|s)|%)(?![\p{L}\p{N}_]))?|\b(?:Qa|MRd|Mz|mx|Iy|Iz|MITC4|MITC9)\b|P-Δ|Y–Z|X–Y|[+≤%]/gu) ?? [])
    .map((token) => {
      const quantity = token.match(/^([+−-]?)(\d+(?:[.,]\d+)?)(?:\s*(\S+))?$/u);
      return quantity
        ? `${quantity[1].replace('−', '-')}${Number(quantity[2].replace(',', '.'))}${quantity[3] ?? ''}`
        : token;
    }).sort();
}

function safetyData(block: Block, locale = 'en') {
  if (block.k === 'table') {
    return {
      caption: safetyTokens(block.caption, locale),
      head: block.head.map((cell) => safetyTokens(cell, locale)),
      rows: block.rows.map((row) => row.map((cell) => safetyTokens(cell, locale))),
    };
  }
  const prose = block.k === 'ul' || block.k === 'ol'
      ? block.items
      : block.k === 'img' || block.k === 'photo' || block.k === 'video'
        ? [block.alt, block.caption]
        : block.k === 'embed'
          ? [block.label, block.query]
          : block.k === 'ext'
            ? [block.t, block.label, block.href]
            : block.k === 'link'
              ? [block.t, block.slug]
              : block.k === 'coverage'
                ? Object.values(block.labels.areas)
                : [block.t];
  return prose.flatMap((text) => safetyTokens(text, locale)).sort();
}

describe('0.5.0 release notes in the newly offered languages', () => {
  it.each(reviewedLocales)('%s preserves every block and its safety data', (locale) => {
    expect(PUBLIC_LOCALES).toContain(locale);
    const post = findPost('stabileo-0-5-0')!;
    const body = post.i18n[locale];
    expect(body, `${locale}: missing release notes`).toBeDefined();
    expect(body!.title).not.toBe(post.i18n.en.title);
    expect(body!.excerpt).not.toBe(post.i18n.en.excerpt);
    expect(body!.blocks.map((block) => block.k)).toEqual(post.i18n.en.blocks.map((block) => block.k));
    body!.blocks.forEach((block, index) => {
      expect(safetyData(block, locale), `${locale}: block ${index}`).toEqual(safetyData(post.i18n.en.blocks[index]));
      const source = post.i18n.en.blocks[index];
      if (block.k === 'ext' && source.k === 'ext') expect(block.href).toBe(source.href);
      if (block.k === 'link' && source.k === 'link') expect(block.slug).toBe(source.slug);
    });
  });

  it.each(reviewedLocales)('%s writes integer counts with local grouping and preserves their values', (locale) => {
    expect(PUBLIC_LOCALES).toContain(locale);
    const post = findPost('stabileo-0-5-0')!;
    const grouping = new Intl.NumberFormat(locale).format(10000).charAt(2);
    const pattern = new RegExp(`\\b\\d{1,3}(?:${grouping === '.' ? '\\.' : grouping}\\d{3})+\\b`, 'g');
    const sourceCounts = JSON.stringify(post.i18n.en.blocks).match(/\b\d{1,3}(?:,\d{3})+\b/g)!;
    const localCounts = JSON.stringify(post.i18n[locale]!.blocks).match(pattern) ?? [];
    expect(sourceCounts.length).toBeGreaterThan(0);
    expect(localCounts.map((count) => Number(count.split(grouping).join(''))))
      .toEqual(sourceCounts.map((count) => Number(count.replaceAll(',', ''))));
  });

  it.each(reviewedLocales)('%s rejects magnitudes swapped between advisories', (locale) => {
    expect(PUBLIC_LOCALES).toContain(locale);
    const post = findPost('stabileo-0-5-0')!;
    const source = post.i18n.en.blocks.find((block) => block.k === 'table')!;
    const table = structuredClone(post.i18n[locale]!.blocks.find((block) => block.k === 'table')!);
    const first = table.rows[0][2].match(/\d+ %/)![0];
    const second = table.rows[1][2].match(/\d+ %/)![0];
    table.rows[0][2] = table.rows[0][2].replace(first, second);
    table.rows[1][2] = table.rows[1][2].replace(second, first);
    expect(() => expect(safetyData(table, locale)).toEqual(safetyData(source))).toThrow();
  });
});

describe('0.5.0 release-note review regressions', () => {
  it.each(([
    ['en', 'German, French and Turkish are offered again.'],
    ['es', 'El alemán, el francés y el turco vuelven a estar disponibles.'],
    ['pt', 'Alemão, francês e turco voltam a ser oferecidos.'],
    ['de', 'Deutsch, Französisch und Türkisch werden wieder angeboten.'],
    ['fr', 'L’allemand, le français et le turc sont à nouveau proposés.'],
    ['tr', 'Almanca, Fransızca ve Türkçe yeniden sunuluyor.'],
    ['hu', 'A német, a francia és a török nyelv ismét elérhető.'],
  ] as const).filter(([locale]) => locale !== 'hu' || research))('%s describes the languages as available again', (locale, wording) => {
    expect(PUBLIC_LOCALES).toContain(locale);
    const post = findPost('stabileo-0-5-0')!;
    const blockIndex = post.i18n.en.blocks.findIndex((block) =>
      block.k === 'ul' && block.items.some((item) => item.startsWith('German, French and Turkish')));
    expect(blockIndex).toBeGreaterThanOrEqual(0);
    const source = post.i18n.en.blocks[blockIndex];
    const translated = post.i18n[locale]!.blocks[blockIndex];
    expect(source.k).toBe('ul');
    expect(translated.k).toBe('ul');
    if (source.k !== 'ul' || translated.k !== 'ul') throw new Error('Missing release feature list');
    const itemIndex = source.items.findIndex((item) => item.startsWith('German, French and Turkish'));
    expect(translated.items[itemIndex]).toBe(wording);
  });

  it.each(reviewedLocales)('%s writes every decimal value with a decimal comma', (locale) => {
    expect(PUBLIC_LOCALES).toContain(locale);
    const post = findPost('stabileo-0-5-0')!;
    const source = JSON.stringify(post.i18n.en.blocks);
    const translated = JSON.stringify(post.i18n[locale]!.blocks);
    const decimals = source.match(/(?<![\d.])\d+\.\d+(?![\d.])/g)!;
    expect(decimals.length).toBeGreaterThan(0);
    expect(translated.match(/\d+,\d+/g) ?? [])
      .toEqual(decimals.map((value) => new Intl.NumberFormat(locale, { useGrouping: false }).format(Number(value))));
    expect(safetyTokens(translated, locale)).toEqual(safetyTokens(source, 'en'));
  });

  describe.each(reviewedLocales)('%s signed quantities and units', (locale) => {
    it.each([
      ['unit prefix', (quantity: string) => quantity.replace('Hz', 'kHz')],
      ['missing unit', (quantity: string) => quantity.replace('Hz', '')],
      ['minus sign', (quantity: string) => `-${quantity}`],
      ['Unicode minus sign', (quantity: string) => `−${quantity}`],
    ] as const)('rejects a changed %s in an advisory', (_, mutate) => {
      expect(PUBLIC_LOCALES).toContain(locale);
      const post = findPost('stabileo-0-5-0')!;
      const source = post.i18n.en.blocks.find((block) => block.k === 'table')!;
      const table = structuredClone(post.i18n[locale]!.blocks.find((block) => block.k === 'table')!);
      const sourceRow = source.rows.find((row) => /\d+\.\d+ Hz/.test(row[2]))!;
      const row = table.rows.find((row) => row[0] === sourceRow[0])!;
      const quantity = row[2].match(/\d+[.,]\d+ Hz/)![0];
      row[2] = row[2].replace(quantity, mutate(quantity));
      expect(() => expect(safetyData(table, locale)).toEqual(safetyData(source))).toThrow();
    });
  });
});

it.each(['', '0'])('keeps main release-note languages public with research=%j', async (research) => {
  vi.stubGlobal('__PUBLIC_FEATURES__', { ...__PUBLIC_FEATURES__, research: research === '1' });
  vi.resetModules();
  try {
    const { PUBLIC_LOCALES: defaults } = await import('../../i18n/offered');
    for (const locale of ['en', 'es', 'pt', 'de', 'fr', 'tr'] as const) expect(defaults).toContain(locale);
  } finally {
    vi.unstubAllGlobals();
    vi.resetModules();
  }
});

it('publishes the Hungarian 0.6.1 article with every block and its safety data when research is built', () => {
  const post = findPost('stabileo-0-6-1')!;
  const body = post.i18n.hu;
  expect(PUBLIC_LOCALES.includes('hu')).toBe(research);
  if (!research) {
    expect(body).toBeUndefined();
    return;
  }
  expect(body).toBeDefined();
  expect(body!.blocks.map((block) => block.k)).toEqual(post.i18n.en.blocks.map((block) => block.k));
  body!.blocks.forEach((block, index) => {
    const source = post.i18n.en.blocks[index];
    expect(safetyData(block, 'hu'), `hu: block ${index}`).toEqual(safetyData(source));
    if (block.k === 'ext' && source.k === 'ext') expect(block.href).toBe(source.href.replace(/\/docs\/releases\/v0\.6\.1\.md$/, '/docs/releases/v0.6.1.hu.md'));
    if (block.k === 'link' && source.k === 'link') expect(block.slug).toBe(source.slug);
  });
});

it('known wrong result: #2595 — the Italian release summary fits search results with both open checks', () => {
  const excerpt = findPost('stabileo-0-5-0')!.i18n.it!.excerpt;
  for (const status of italianOpenChecks) expect(excerpt).toMatch(status);
  expect(excerpt.length).toBeLessThanOrEqual(300);
});

const italianOpenChecks = [/(?:^|, )con la verifica a torsione ancora incompleta \(SA-2026-040\)/, /\(SA-2026-040\) e il collasso plastico 2D rifiutato \(SA-2026-044\)\./];

it.each([
  [0, 'ancora incompleta', 'completa'],
  [1, 'rifiutato', 'consentito'],
] as const)('known wrong result: #2595 — reversed advisory status fails: %s', (index, status, reversed) => {
  const excerpt = findPost('stabileo-0-5-0')!.i18n.it!.excerpt;
  expect(excerpt).toMatch(italianOpenChecks[index]);
  const changed = excerpt.replace(status, reversed);
  expect(changed).not.toMatch(italianOpenChecks[index]);
});

it('known wrong result: #2595 — the torsion status cannot be negated by its prefix', () => {
  expect('Non c’è più alcuna verifica a torsione ancora incompleta (SA-2026-040)').not.toMatch(italianOpenChecks[0]);
});

it.each([
  ['en', 'Repeated eigenvalues keep their multiplicity.'],
  ['es', 'Los autovalores repetidos conservan su multiplicidad.'],
  ['pt', 'Autovalores repetidos mantêm sua multiplicidade.'],
  ['de', 'Mehrfache Eigenwerte behalten ihre Vielfachheit.'],
  ['fr', 'Les valeurs propres multiples conservent leur multiplicité.'],
  ['tr', 'Tekrarlı özdeğerler katlılıklarını korur.'],
  ['hu', 'Az ismétlődő sajátértékek megtartják a multiplicitásukat.'],
  ['it', 'Gli autovalori ripetuti mantengono la loro molteplicità.'],
  ['zh', '重复特征值保留其重数。'],
] as const)('the %s 0.5.0 notes keep the multiplicity of repeated eigenvalues beside the equilibrium and orthogonality checks', (locale, sentence) => {
  const post = findPost('stabileo-0-5-0')!;
  const source = post.i18n.en.blocks;
  const blockIndex = source.findIndex((block) => block.k === 'ul' && block.items.some((item) => item.startsWith('Repeated eigenvalues')));
  const sourceBlock = source[blockIndex];
  if (sourceBlock.k !== 'ul') throw new Error('Missing 0.5.0 solver list');
  const itemIndex = sourceBlock.items.findIndex((item) => item.startsWith('Repeated eigenvalues'));
  const body = post.i18n[locale];
  if (!PUBLIC_LOCALES.includes(locale)) return;
  const block = body!.blocks[blockIndex];
  if (block.k !== 'ul') throw new Error(`${locale}: missing 0.5.0 solver list`);
  expect(block.items[itemIndex].startsWith(sentence)).toBe(true);
});
