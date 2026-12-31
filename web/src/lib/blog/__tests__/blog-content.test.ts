/**
 * The blog's content, checked as data.
 *
 * A post is a structured object in three languages (see ../types.ts), which
 * makes two classes of defect testable that prose in a CMS would not be:
 *
 *  - A translation that lost a section. The three languages must have the same
 *    blocks in the same order, so a Portuguese post cannot quietly ship
 *    missing the case study.
 *  - A number that drifted. Every figure in this post is an output of the
 *    solver and the CIRSOC 201 module, taken from the JAIE 2026 paper. The
 *    tables are compared across languages digit for digit (allowing for the
 *    decimal comma), and the governing values are asserted literally — so
 *    "tidying" 105.6 to 105 fails here rather than being published as
 *    engineering.
 */
import safetyAdvisoriesDe from '../translations/de/safety-advisories';
import { findStandingPage } from '../pages';
import { describe, it, expect } from 'vitest';
import { POSTS, findPost } from '..';
import huAdvisories from '../translations/hu/safety-advisories';
import { readingMinutes, wordCount, addTranslations, inLocale, type Block, type Localized, type PostBody } from '../types';
import { type PublicLocale, dictFor } from '../../i18n/store.svelte';
import { completeLocales } from '../../i18n/locales/all';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const REQUIRED = completeLocales() as PublicLocale[];
const written = (post: { i18n: Partial<Record<PublicLocale, PostBody>> }) =>
  (Object.keys(post.i18n) as PublicLocale[]).filter((l) => post.i18n[l]);

// Thousands may be grouped with a comma, a point or a (non-breaking) space depending on the
// language: "15,833", "15.833" and "15 833" are one number, while "0,976" is a decimal.
const SCREENSHOTS = fileURLToPath(new URL('../../../../public/screenshots/', import.meta.url));

function webpSize(file: string): [number, number] {
  const b = readFileSync(file);
  const chunk = b.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (chunk === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (chunk === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return [1 + (bits & 0x3fff), 1 + ((bits >> 14) & 0x3fff)];
  }
  throw new Error(`${file}: not a WebP`);
}

function normalizeNumber(cell: string): string | null {
  const c = cell.trim();
  if (/^-?[1-9]\d{0,2}(?:[.,\s\u00a0\u202f]\d{3})+$/.test(c)) return c.replace(/[.,\s\u00a0\u202f]/g, '');
  const n = c.replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(n) ? n : null;
}

/** The numbers in a table, decimal comma normalised away. */
function numericCells(blocks: Block[]): string[] {
  const out: string[] = [];
  for (const b of blocks) {
    if (b.k !== 'table') continue;
    for (const row of b.rows) {
      for (const cell of row) {
        const n = normalizeNumber(cell);
        if (n !== null) out.push(n);
      }
    }
  }
  return out;
}

describe('blog posts', () => {
  it('publishes at least one post', () => {
    expect(POSTS.length).toBeGreaterThan(0);
  });

  it('lists in the curated reading order, and that order is unambiguous', () => {
    const orders = POSTS.map((p) => p.order);
    expect([...orders].sort((a, b) => a - b)).toEqual(orders);
    // Two posts sharing an order makes the index depend on array position,
    // which is exactly the accident `order` exists to remove.
    expect(new Set(orders).size).toBe(POSTS.length);
  });

  it('publishes in the same direction it is read', () => {
    // Not a hard requirement — `order` decides and dates are free to diverge
    // later — but while they do agree, a post dated before the one above it
    // is far more likely to be a typo than a decision.
    const dates = POSTS.map((p) => p.date);
    expect([...dates].sort()).toEqual(dates);
  });

  for (const post of POSTS) {
    describe(post.slug, () => {
      it('has a URL-safe, unique slug and an ISO date', () => {
        expect(post.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
        expect(POSTS.filter((p) => p.slug === post.slug)).toHaveLength(1);
        expect(post.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(findPost(post.slug)).toBe(post);
      });

      it('credits its authors and tags itself with keys that exist', () => {
        expect(post.authors.length).toBeGreaterThan(0);
        for (const author of post.authors) expect(author.trim()).not.toBe('');
        for (const key of post.tagKeys) {
          for (const locale of REQUIRED) {
            expect(dictFor(locale)[key], `${key} missing from ${locale}`).toBeTruthy();
          }
        }
      });

      it('is written in every complete language', () => {
        for (const locale of REQUIRED) expect(post.i18n[locale], `${locale} body missing`).toBeTruthy();
      });

      for (const locale of written(post)) {
        it(`${locale}: has a title, an excerpt and no empty block`, () => {
          const body = post.i18n[locale]!;
          expect(body, `${locale} body missing`).toBeTruthy();
          expect(body.title.trim()).not.toBe('');
          expect(body.excerpt.trim()).not.toBe('');
          expect(body.excerpt.length + (body.excerpt.match(/[\p{Script=Han}\u3000-\u303f\uff00-\uffef]/gu)?.length ?? 0), `${locale} excerpt is wider than a result page shows`).toBeLessThanOrEqual(300);
          expect(body.blocks.length).toBeGreaterThan(5);

          for (const b of body.blocks) {
            if (b.k === 'ul' || b.k === 'ol') {
              expect(b.items.length).toBeGreaterThan(0);
              for (const item of b.items) expect(item.trim()).not.toBe('');
            } else if (b.k === 'embed') {
              // The label is what a reader sees before deciding to load an
              // application into the page; it has to say what they are getting.
              expect(b.label.trim().length).toBeGreaterThan(30);
              expect(b.query).toMatch(/example=/);
            } else if (b.k === 'img') {
              expect(b.alt.trim().length, `${b.base}: alt`).toBeGreaterThan(30);
              expect(b.caption.trim()).not.toBe('');
            } else if (b.k === 'table') {
              expect(b.caption.trim()).not.toBe('');
              expect(b.head.length).toBeGreaterThan(1);
              expect(b.rows.length).toBeGreaterThan(0);
              for (const row of b.rows) expect(row).toHaveLength(b.head.length);
            } else if (b.k === 'photo' || b.k === 'video') {
              expect(b.alt.trim().length).toBeGreaterThan(20);
              expect(b.caption.trim()).not.toBe('');
            } else if (b.k === 'coverage') {
              expect(Object.values(b.labels.areas).every((t) => t.trim() !== '')).toBe(true);
            } else {
              expect(b.t.trim()).not.toBe('');
            }
          }
        });

        it(`${locale}: reports a sane reading time`, () => {
          const minutes = readingMinutes(post.i18n[locale]!);
          expect(minutes).toBeGreaterThan(0);
          expect(minutes).toBeLessThan(60);
        });
      }

      it('has the same structure in every language', () => {
        const shape = (l: PublicLocale, expectedLocale?: PublicLocale) =>
          post.i18n[l]!.blocks.map((b) =>
            b.k === 'ul' || b.k === 'ol'
              ? `${b.k}:${b.items.length}`
              : b.k === 'table'
                ? `table:${b.head.length}x${b.rows.length}`
                : b.k === 'embed'
                  ? `embed:${b.mode ?? 'basic'}:${b.query}`
                  : b.k === 'app'
                    ? `app:${b.mode ?? 'basic'}:${b.query}`
                  : b.k === 'photo' || b.k === 'video'
                    ? `${b.k}:${b.src}:${b.w}x${b.h}`
                  : b.k === 'link'
                    ? `link:${b.slug}`
                    : b.k === 'ext'
                      ? `ext:${expectedLocale && expectedLocale !== 'en'
                        ? b.href.replace(/(\/docs\/releases\/v0\.6\.[01])\.md$/, `$1.${expectedLocale}.md`)
                        : b.href}`
                      : b.k === 'img'
                        ? `img:${b.base}:${b.w}x${b.h}`
                        : b.k,
          );
        for (const locale of written(post)) {
          expect(shape(locale), `${locale} does not match the English structure`).toEqual(shape('en', locale));
        }
      });

      it('quotes the same numbers in every language', () => {
        const en = numericCells(post.i18n.en.blocks);
        expect(en.length).toBeGreaterThan(0);
        for (const locale of written(post)) {
          expect(numericCells(post.i18n[locale]!.blocks), `${locale} table numbers differ`).toEqual(en);
        }
      });

      it('links only to posts that exist, and never to itself', () => {
        // A link block whose slug resolves to nothing renders nothing — so the
        // failure has to be caught here, where it is loud, and not on the page.
        for (const locale of written(post)) {
          for (const b of post.i18n[locale]!.blocks) {
            if (b.k !== 'link') continue;
            expect(b.slug.startsWith('/') ? findStandingPage(b.slug) : findPost(b.slug), `${locale}: no post or page "${b.slug}"`).toBeTruthy();
            expect(b.slug).not.toBe(post.slug);
          }
        }
      });

      it('links outside the blog only to the project\'s own repository', () => {
        // An external link is a promise about where the reader lands; the
        // only place this blog vouches for is the project's repository.
        for (const locale of written(post)) {
          for (const b of post.i18n[locale]!.blocks) {
            if (b.k !== 'ext') continue;
            expect(b.href, `${locale}: ${b.href}`).toMatch(/^https:\/\/github\.com\/lambdaclass\/stabileo\/[\w./#-]+$/);
            expect(b.label.trim()).not.toBe('');
          }
        }
      });

      it('shows at least one screenshot or photo, and every screenshot it shows is committed at the size it declares', () => {
        const images = post.i18n.en.blocks.filter((b): b is Extract<Block, { k: 'img' }> => b.k === 'img');
        expect(images.length + post.i18n.en.blocks.filter((b) => b.k === 'photo' || b.k === 'video').length).toBeGreaterThan(0);
        for (const img of images) {
          for (const w of [800, 1600]) {
            for (const ext of ['avif', 'webp']) {
              expect(existsSync(`${SCREENSHOTS}${img.base}-${w}.${ext}`), `${img.base}-${w}.${ext}`).toBe(true);
            }
          }
          expect(webpSize(`${SCREENSHOTS}${img.base}-1600.webp`), img.base).toEqual([img.w, img.h]);
          expect(webpSize(`${SCREENSHOTS}${img.base}-800.webp`)[0], img.base).toBe(800);
        }
        const alts = (l: PublicLocale) => post.i18n[l]!.blocks.flatMap((b) => (b.k === 'img' ? [b.alt] : []));
        for (const locale of written(post).filter((l) => l !== 'en')) {
          alts(locale).forEach((alt, i) => expect(alt, `${locale} alt ${i} is the English one`).not.toBe(alts('en')[i]));
        }
      });

      it('shows only photos that are committed at both widths, in both formats', async () => {
        const { existsSync } = await import('node:fs');
        const { join } = await import('node:path');
        for (const b of post.i18n.en.blocks) {
          if (b.k !== 'photo') continue;
          for (const file of [`${b.src}-800.avif`, `${b.src}-800.webp`, `${b.src}-1600.avif`, `${b.src}-1600.webp`]) {
            expect(existsSync(join(__dirname, '../../../../public/photos', file)), file).toBe(true);
          }
        }
      });

      it('shows only clips that are committed with their poster, silent and at the size they declare', () => {
        for (const b of post.i18n.en.blocks) {
          if (b.k !== 'video') continue;
          const dir = fileURLToPath(new URL('../../../../public/videos/', import.meta.url));
          expect(existsSync(`${dir}${b.src}-poster.webp`), `${b.src}-poster.webp`).toBe(true);
          expect(webpSize(`${dir}${b.src}-poster.webp`), b.src).toEqual([b.w, b.h]);
          const mp4 = readFileSync(`${dir}${b.src}.mp4`);
          // A clip that loops like a GIF carries no sound: an audio track would
          // be a second thing to translate and a reason for the browser to refuse autoplay.
          const handlers: string[] = [];
          for (let i = mp4.indexOf('hdlr'); i >= 0; i = mp4.indexOf('hdlr', i + 4)) handlers.push(mp4.toString('ascii', i + 12, i + 16));
          expect(handlers, `${b.src}.mp4 tracks`).toContain('vide');
          expect(handlers, `${b.src}.mp4 has an audio track`).not.toContain('soun');
          expect(mp4.length, `${b.src}.mp4 size`).toBeLessThan(4_000_000);
        }
      });

      it('does not translate the slug', () => {
        // A link that changes with the reader's language is a link that breaks
        // when it is shared.
        expect(post.slug).toBe(post.slug.toLowerCase());
      });
    });
  }
});

describe('the determinism-boundary post keeps the solver’s numbers', () => {
  const post = findPost('the-determinism-boundary');

  it('exists', () => {
    expect(post).toBeTruthy();
  });

  it('quotes the portal frame exactly as the solver reported it', () => {
    // §6.1: the beam fails at 25×40 and passes at 30×55, and the DEMAND RISES
    // when the section grows — that inversion is the point of the post, so it
    // is asserted rather than left to prose.
    const nums = numericCells(post!.i18n.en.blocks);
    expect(nums.slice(0, 6)).toEqual(['80.8', '73.3', '1.10', '105.6', '108.6', '0.97']);
    expect(Number(nums[3])).toBeGreaterThan(Number(nums[0]));
  });

  it('quotes the removed column exactly as the solver reported it', () => {
    // §6.3: intact, after the column is removed, and resized.
    const nums = numericCells(post!.i18n.en.blocks);
    expect(nums.slice(6)).toEqual([
      '54.2', '125.3', '0.43',
      '203.9', '125.3', '1.63',
      '189.8', '313.7', '0.61',
    ]);
  });
});

describe('the bars-or-finite-elements post keeps the engine’s numbers', () => {
  const post = findPost('bars-or-finite-elements');
  const tables = () => post!.i18n.en.blocks.filter((b) => b.k === 'table') as Extract<Block, { k: 'table' }>[];

  it('exists', () => {
    expect(post).toBeTruthy();
  });

  it('shows a straight bar giving the closed form however it is split', () => {
    // The whole first argument: 2, 4, 10 or 50 frame elements, one number,
    // and it is 5qL⁴/384EI. A row that differs is not a rounding tweak — it
    // would mean the matrix is not exact, and the section would be false.
    const [hermite] = tables();
    const values = hermite.rows.map((r) => r[1]);
    expect(new Set(values)).toEqual(new Set(['1.5625']));
    const q = 10, L = 6, EI = 30000e3 * (0.2 * 0.6 ** 3) / 12;
    expect(((5 * q * L ** 4) / (384 * EI)) * 1000).toBeCloseTo(1.5625, 6);
  });

  it('quotes the slenderness table as the engine reported it', () => {
    const slender = tables()[1];
    expect(slender.rows.map((r) => r.slice(2, 4))).toEqual([
      ['12.500', '12.567'],
      ['1.5625', '1.5961'],
      ['0.19531', '0.21206'],
      ['0.042188', '0.052145'],
      ['0.012500', '0.019017'],
    ]);
    // The frame column is the closed form, 5qL⁴/384EI, to the digits printed.
    const q = 10, L = 6, E = 30000e3, b = 0.2;
    for (const r of slender.rows) {
      const h = Number(r[1]);
      const eb = ((5 * q * L ** 4) / (384 * E * (b * h ** 3) / 12)) * 1000;
      const decimals = r[2].split('.')[1]?.length ?? 0;
      expect(Math.abs(Number(r[2]) - eb)).toBeLessThanOrEqual(0.5 * 10 ** -decimals + 1e-12);
    }
    // The percentage column is what a calculator gives from the two columns
    // beside it. It was computed from unrounded output while those columns
    // were rounded, and four rows of five disagreed with a reader's check.
    for (const r of slender.rows) {
      const low = (1 - Number(r[2]) / Number(r[3])) * 100;
      expect(`${low.toFixed(1)} %`).toBe(r[4]);
    }
    // Bars always below shells — the post's central claim, asserted rather
    // than left to prose — and the gap widens as the beam gets deeper.
    const gaps = slender.rows.map((r) => 1 - Number(r[2]) / Number(r[3]));
    for (const g of gaps) expect(g).toBeGreaterThan(0);
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeGreaterThan(gaps[i - 1]);
  });

  it('adds up the hand check at L/h = 3', () => {
    // Euler-Bernoulli plus Timoshenko's shear term, qL²/(8κGA) with κ = 5/6.
    // The reader is told to do this with a calculator, so the test does too.
    const q = 10, L = 6, b = 0.2, h = 2, E = 30000e3, nu = 0.2;
    const eb = (5 * q * L ** 4) / (384 * (E * b * h ** 3) / 12);
    const shear = (q * L ** 2) / (8 * (5 / 6) * (E / (2 * (1 + nu))) * b * h);
    expect((eb * 1000).toFixed(4)).toBe('0.0422');
    expect((shear * 1000).toFixed(4)).toBe('0.0108');
    expect(((eb + shear) * 1000).toFixed(4)).toBe('0.0530');
    expect(tables()[2].rows.map((r) => r[1])).toEqual(['0.0422', '0.0530', '0.0521', '0.0523']);
  });

  it('keeps each wall ratio consistent with its own displacements', () => {
    for (const row of tables()[3].rows) {
      const ratio = Number(row[3]) / Number(row[2]);
      expect(ratio.toFixed(2), row[0]).toBe(row[4].split(' ')[0]);
    }
  });
});

describe('reading time', () => {
  it('counts Vietnamese by its syllables, one and a half to a word', () => {
    const body = { title: 'Phân tích kết cấu', excerpt: 'Cầu dầm thép', blocks: [] } as unknown as PostBody;
    expect(wordCount(body)).toBe(5);
  });
  it('counts no sign standing alone as a word', () => {
    const body = { title: 'Une poutre : 12 % de trop', excerpt: 'Refaire le calcul ; puis revoir', blocks: [] } as unknown as PostBody;
    expect(wordCount(body)).toBe(10);
  });
  it('counts the linked post\u2019s title a link block renders', () => {
    const body = { title: 'One', excerpt: 'Two', blocks: [{ k: 'link', slug: 'other', t: 'Read next:' }] } as unknown as PostBody;
    expect(wordCount(body)).toBe(4);
    expect(wordCount(body, () => 'The other post')).toBe(7);
  });
});

describe('the safety-advisories post quotes the advisories', () => {
  const post = findPost('safety-advisories');

  const advisoryLocales = [...new Set<PublicLocale>([...REQUIRED, 'hu'])];
  const advisoryDirectory = new URL('../../../../../docs/advisories/', import.meta.url);

  function advisoryBlocks(locale: PublicLocale): Block[] {
    const body = post!.i18n[locale] ?? (locale === 'hu' ? huAdvisories : undefined);
    expect(body, locale).toBeDefined();
    return body!.blocks;
  }

  function expectNextReleaseAdvisories(blocks: Block[], locale: PublicLocale): void {
    const index = readFileSync(new URL('README.md', advisoryDirectory), 'utf8');
    const advisories = [...index.matchAll(/^\| \[(SA-\d{4}-\d{3})\]\(([^)]+)\) \| .* \| the next release after 0\.6\.4 \|/gm)];
    expect(advisories.length).toBeGreaterThan(0);
    const [, firstId] = advisories[0]!;
    const summary = blocks.find((block) => block.k === 'table')!;
    const firstRow = summary.rows.findIndex(([id]) => id === firstId);
    expect(firstRow, locale).toBeGreaterThanOrEqual(0);
    const nextRelease = summary.rows[firstRow]![3];
    const rows = summary.rows.slice(firstRow).filter((row) => row[3] === nextRelease);
    const expected = advisories.flatMap(([, id, filename], i) => {
      expect(rows[i]?.[0], `${locale}: ${id} summary row`).toBe(id);
      expect(existsSync(new URL(filename!, advisoryDirectory)), id).toBe(true);
      return [
        { k: 'note', t: id + ' — ' + nextRelease + ((locale === 'zh' || locale === 'ja') ? '。' : '.') },
        { k: 'ext', label: id, href: 'https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/' + filename },
      ];
    });
    expect(rows, locale).toHaveLength(advisories.length);
    const start = blocks.findIndex((block) => block.k === 'note' && block.t.startsWith(firstId + ' — '));
    expect(start, locale).toBeGreaterThanOrEqual(0);
    expect(blocks.slice(start, start + expected.length), locale).toMatchObject(expected);
  }

  it.each(advisoryLocales)('known wrong result: #2589 — %s lists every advisory awaiting the next release with its own adjacent link', (locale) => {
    expect(readdirSync(advisoryDirectory)).toContain('SA-2026-122-generated-load-combinations.md');
    expectNextReleaseAdvisories(advisoryBlocks(locale), locale);
  });

  const omittedAdvisories = advisoryLocales.flatMap((locale) =>
    ['SA-2026-121', 'SA-2026-122'].map((id) => ({ locale, id })));

  it.each(omittedAdvisories)('known wrong result: #2589 — $locale rejects omission of $id from both the summary and evidence blocks', ({ locale, id }) => {
    const blocks = advisoryBlocks(locale);
    const summary = blocks.find((block) => block.k === 'table')!;
    expect(summary.rows.some(([rowId]) => rowId === id), id).toBe(true);
    const withoutAdvisory = blocks
      .filter((block) => !(block.k === 'note' && block.t.startsWith(id + ' — ')))
      .filter((block) => !(block.k === 'ext' && block.label === id))
      .map((block) => block === summary
        ? { ...summary, rows: summary.rows.filter(([rowId]) => rowId !== id) }
        : block);
    expect(() => expectNextReleaseAdvisories(withoutAdvisory, locale)).toThrow(`${locale}: ${id} summary row`);
  });

  const emptyCaseRecovery: Record<PublicLocale, string> = {
    en: 'Remove confirmed obsolete empty load cases from the model, including cases already empty in 0.6.4. Regenerate the combinations and verify that they exclude those case IDs before rerunning affected analyses.',
    es: 'Eliminá del modelo los estados de carga vacíos que hayas confirmado como obsoletos, incluidos los que ya estaban vacíos en la versión 0.6.4. Regenerá las combinaciones y verificá que no incluyan los identificadores de esos estados antes de repetir los análisis afectados.',
    pt: 'Remova do modelo os casos de carga vazios confirmados como obsoletos, inclusive os que já estavam vazios na versão 0.6.4. Gere novamente as combinações e verifique se elas excluem os identificadores desses casos antes de refazer as análises afetadas.',
    de: 'Entfernen Sie nachweislich veraltete leere Lastfälle aus dem Modell, auch wenn sie bereits in Version 0.6.4 leer waren. Erzeugen Sie die Kombinationen neu und prüfen Sie, dass sie diese Lastfall-IDs ausschließen, bevor Sie die betroffenen Berechnungen wiederholen.',
    fr: 'Supprimez du modèle les cas de charge vides dont vous avez confirmé qu’ils sont obsolètes, y compris ceux qui étaient déjà vides dans la version 0.6.4. Régénérez les combinaisons et vérifiez qu’elles excluent les identifiants de ces cas avant de relancer les analyses concernées.',
    hu: 'Távolítsa el a modellből a bizonyítottan elavult üres tehereseteket, azokat is, amelyek már a 0.6.4-es verzióban üresek voltak. Hozza létre újra a kombinációkat, és az érintett számítások megismétlése előtt ellenőrizze, hogy a kombinációk nem tartalmazzák ezeket a tehereset-azonosítókat.',
    tr: 'Artık geçerli olmadığını doğruladığınız boş yük durumlarını, 0.6.4 sürümünde zaten boş olanlar dahil, modelden kaldırın. Birleşimleri yeniden oluşturun ve etkilenen analizleri tekrarlamadan önce bu yük durumu kimliklerinin birleşimlerde yer almadığını doğrulayın.',
    it: 'Rimuovi dal modello i casi di carico vuoti che hai verificato essere obsoleti, compresi quelli già vuoti nella versione 0.6.4. Rigenera le combinazioni e verifica che escludano gli identificativi di questi casi prima di ripetere le analisi interessate.',
    zh: '从模型中删除经确认已失效的空荷载工况，包括在 0.6.4 版中已经为空的工况。重新生成组合，并在重新进行受影响的分析前，核实新组合不含这些工况的编号。',
    nl: "Verwijder bevestigde verouderde lege belastinggevallen uit het model, inclusief gevallen die in 0.6.4 al leeg waren. Genereer de combinaties opnieuw en verifieer dat ze die gevals-ID's uitsluiten voordat je getroffen analyses opnieuw uitvoert.",
    ru: "Удалите из модели подтверждённые устаревшие пустые загружения, включая загружения, которые уже были пустыми в 0.6.4. Заново сгенерируйте сочетания и убедитесь, что они не содержат идентификаторы этих загружений, прежде чем пересчитывать затронутые расчёты.",
    id: "Hapus dari model kasus beban kosong usang yang telah dikonfirmasi, termasuk kasus yang sudah kosong di 0.6.4. Bangkitkan ulang kombinasi dan verifikasi bahwa kombinasi itu tidak memuat ID kasus tersebut sebelum menjalankan ulang analisis yang terdampak.",
    ja: "生成された組合せが、必要な択一ケースや手動の屋根積載荷重を省いたり、誤った積雪の基準を使ったり、廃止された風のケースを含めたりすることがあった。荷重、規則の係数、包絡線の構成を確認してください。0.6.4 ですでに空になっているケースを含め、廃止が確認された空の荷重ケースをモデルから削除してください。組合せを再生成し、それらのケース ID が除かれていることを確認してから、影響を受ける解析を再実行してください。",
    vi: "Hãy xóa khỏi mô hình các trường hợp tải rỗng đã lỗi thời được xác nhận, kể cả những trường hợp đã rỗng từ 0.6.4. Hãy tạo lại các tổ hợp và kiểm tra rằng chúng loại trừ các mã trường hợp tải đó trước khi chạy lại các phân tích bị ảnh hưởng.",
    ko: "이미 0.6.4에서 비어 있는 케이스를 포함하여, 확인된 폐기된 빈 하중 케이스를 모델에서 제거하십시오. 조합을 다시 생성하고 그 케이스 ID가 제외되었는지 확인한 다음 영향받은 해석을 다시 실행하십시오.",
    pl: "Usuń z modelu potwierdzone nieaktualne puste przypadki obciążenia, w tym przypadki puste już w 0.6.4. Wygeneruj ponownie kombinacje i sprawdź, czy wykluczają te identyfikatory przypadków, zanim uruchomisz ponownie analizy, których to dotyczy.",
  };

  it.each(advisoryLocales)('known wrong result: #2589 — %s summarizes how to exclude obsolete empty cases from regenerated combinations', (locale) => {
    const release = locale === 'en' ? 'v0.6.4.md' : `v0.6.4.${locale}.md`;
    const notes = readFileSync(new URL(`../releases/${release}`, advisoryDirectory), 'utf8');
    const releaseRow = notes.split('\n').find((line) => line.startsWith('| [SA-2026-122]('));
    const summary = advisoryBlocks(locale).find((block) => block.k === 'table');
    const blogRow = summary?.rows.find(([id]) => id === 'SA-2026-122');
    expect.soft(releaseRow, `${locale}: release notes`).toContain(emptyCaseRecovery[locale]);
    expect.soft(blogRow?.[1], `${locale}: blog`).toContain(emptyCaseRecovery[locale]);
  });

  it('SA-2026-127 requires connectivity along the full wall–slab junction', () => {
    const advisory = readFileSync(new URL('SA-2026-127-unmeshed-wall-slab-junctions.md', advisoryDirectory), 'utf8');
    const fixedIn = advisory.split('## Fixed in\n')[1]?.split('\n## ')[0]?.replace(/\s+/g, ' ');
    const index = readFileSync(new URL('README.md', advisoryDirectory), 'utf8');
    const indexRow = index.split('\n').find((line) => line.startsWith('| [SA-2026-127]('));
    expect.soft(fixedIn).toContain('shared mesh connectivity along the entire intended junction');
    expect.soft(indexRow).toContain('without shared mesh connectivity along the entire junction');
  });

  function expectAdvisoryWording(locale: PublicLocale, advisoryId: string, wording: string): void {
    const release = locale === 'en' ? 'v0.6.4.md' : `v0.6.4.${locale}.md`;
    const notes = readFileSync(new URL(`../releases/${release}`, advisoryDirectory), 'utf8');
    const releaseRow = notes.split('\n').find((line) => line.startsWith(`| [${advisoryId}](`));
    const summary = advisoryBlocks(locale).find((block) => block.k === 'table');
    const blogRow = summary?.rows.find(([id]) => id === advisoryId);
    expect.soft(releaseRow, `${locale}: release notes`).toContain(wording);
    expect.soft(blogRow?.[1], `${locale}: blog`).toContain(wording);
  }

  it.each<[PublicLocale, string]>([
    ['en', 'along the entire intended junction'],
    ['es', 'a lo largo de toda la unión prevista'],
    ['pt', 'ao longo de toda a junção prevista'],
    ['de', 'über die gesamte vorgesehene Anschlusslänge'],
    ['fr', 'sur toute la longueur de la jonction prévue'],
    ['hu', 'a tervezett csatlakozás teljes hosszában'],
    ['tr', 'amaçlanan birleşimin tamamı boyunca'],
    ['it', 'lungo tutta la giunzione prevista'],
    ['nl', 'langs de hele bedoelde aansluiting'],
    ['zh', '沿整个预期连接线'],
  ])('SA-2026-127 %s requires full-length shared mesh connectivity', (locale, wording) => {
    expectAdvisoryWording(locale, 'SA-2026-127', wording);
  });

  it.each<[PublicLocale, string]>([
    ['it', 'aste dei modelli piani (2D), indipendentemente dalla sezione'],
    ['nl', 'staven van vlakke (2D-)modellen, ongeacht hun doorsnede'],
    ['es', 'barras de modelos planos (2D), independientemente de su sección'],
    ['pt', 'barras de modelos planos (2D), independentemente da seção transversal'],
  ])('SA-2026-128 %s identifies 2D models regardless of section', (locale, wording) => {
    expectAdvisoryWording(locale, 'SA-2026-128', wording);
  });

  const movingLoadCoincidence: Record<PublicLocale, string> = {
    en: 'At exact coincidence, the axle and permanent point load produce a single combined shear jump. The shear between them has one-sided limits as the axle approaches or passes the load. Check both limits with the axle just before and just after the load.',
    es: 'Cuando el eje y la carga puntual permanente coinciden exactamente, producen un único salto combinado de cortante. El cortante entre ambos tiene límites unilaterales al acercarse el eje a la carga o al pasarla. Verificá los dos límites con el eje justo antes y justo después de la carga.',
    pt: 'Quando o eixo e a carga pontual permanente coincidem exatamente, produzem um único salto combinado de esforço cortante. O cortante entre ambos tem limites laterais quando o eixo se aproxima da carga ou passa por ela. Verifique os dois limites com o eixo imediatamente antes e imediatamente depois da carga.',
    de: 'Liegen Achse und ständige Einzellast exakt an derselben Stelle, ergibt sich ein einziger Querkraftsprung aus beiden Lasten. Die Querkraft zwischen den Lasten hat einseitige Grenzwerte, wenn sich die Achse der Einzellast nähert oder sie passiert. Prüfen Sie beide Grenzwerte mit der Achse unmittelbar vor und unmittelbar hinter der Einzellast.',
    fr: 'Lorsque l’essieu et la charge ponctuelle permanente coïncident exactement, ils produisent un seul saut d’effort tranchant dû aux deux charges. L’effort tranchant entre les charges a des limites unilatérales lorsque l’essieu s’approche de la charge permanente ou la dépasse. Vérifiez les deux limites avec l’essieu juste avant et juste après la charge permanente.',
    hu: 'Az egy helyre eső tengelyterhelés és állandó pontteher egyetlen, együttes nyíróerőugrást okoz. A két teher közötti nyíróerőnek egyoldali határértékei vannak, amikor a tengely megközelíti vagy éppen elhagyja a pontterhet. Ellenőrizze mindkét határértéket a pontteher előtt és után közvetlenül elhelyezkedő tengellyel.',
    tr: 'Aks ve kalıcı tekil yük tam olarak aynı konumdayken iki yük birlikte tek bir kesme kuvveti sıçraması oluşturur. Aks tekil yüke yaklaşırken veya onu geçerken iki yük arasındaki kesme kuvvetinin tek taraflı limitleri vardır. Aks tekil yükün hemen önündeyken ve hemen arkasındayken her iki limiti de kontrol edin.',
    it: 'Quando l’asse e il carico puntuale permanente coincidono esattamente, producono un unico salto di taglio combinato. Il taglio tra i due carichi ha limiti unilaterali quando l’asse si avvicina al carico o lo oltrepassa. Verifica entrambi i limiti con l’asse appena prima e appena dopo il carico.',
    zh: '车轴与永久点荷载的位置完全重合时，两项荷载共同产生一次剪力跳变。车轴接近或刚越过该荷载时，两者之间的剪力分别趋于相应的单侧极限。请检查车轴紧邻该荷载前后两个位置所对应的单侧极限。',
    nl: 'Bij exact samenvallen geven de as en de permanente puntlast samen één sprong in de dwarskracht. De dwarskracht ertussen heeft eenzijdige limieten wanneer de as de last nadert of passeert. Controleer beide limieten met de as net vóór en net na de last.',
    ru: "При точном совпадении ось и постоянная сосредоточенная нагрузка дают единый суммарный скачок поперечной силы. Поперечная сила между ними имеет односторонние пределы при приближении оси к нагрузке или её проезде. Проверьте оба предела с осью непосредственно до и непосредственно после нагрузки.",
    id: "Pada saat bertepatan tepat, gandar dan beban terpusat permanen menghasilkan satu lompatan geser gabungan. Gaya geser di antara keduanya memiliki limit satu sisi ketika gandar mendekati atau melewati beban itu. Periksa kedua limit dengan gandar tepat sebelum dan tepat sesudah beban.",
    ja: "軸重と永続的な集中荷重がちょうど一致する位置では、せん断力の跳びは一つにまとまります。両者の間のせん断力は、軸重が荷重に近づくとき、あるいは通過するときに片側極限を持ちます。軸重が荷重の直前と直後にある二つの場合で、両方の極限を確認してください。",
    vi: "Khi trùng khớp chính xác, trục xe và tải trọng tập trung cố định tạo ra một bước nhảy lực cắt gộp duy nhất. Lực cắt giữa hai tải có các giới hạn một phía khi trục xe tiến đến hoặc đi qua tải trọng. Hãy kiểm tra cả hai giới hạn khi trục xe ở ngay trước và ngay sau tải trọng.",
    ko: "정확히 일치하는 위치에서는 차축과 영구 집중하중이 하나로 합쳐진 전단력 도약을 만듭니다. 그 사이의 전단력은 차축이 하중에 다가가거나 지나갈 때 단측 극한을 가집니다. 차축이 하중 바로 앞과 바로 뒤에 있는 두 경우의 극한을 모두 확인하십시오.",
    pl: "Przy dokładnym pokryciu oś i stała siła skupiona dają jeden łączny skok siły poprzecznej. Siła poprzeczna między nimi ma granice jednostronne, gdy oś zbliża się do obciążenia lub je mija. Sprawdź obie granice z osią tuż przed obciążeniem i tuż za nim.",
  };

  it.each(advisoryLocales)('SA-2026-129 coincidence and both approach limits appear in %s', (locale) => {
    expectAdvisoryWording(locale, 'SA-2026-129', movingLoadCoincidence[locale]);
  });

  it('SA-2026-129 coincidence differs from the two approach limits', () => {
    const advisory = readFileSync(new URL('SA-2026-129-moving-load-force-jumps.md', advisoryDirectory), 'utf8');
    const failure = advisory.split('## What was wrong\n')[1]?.split('\n## ')[0]?.replace(/\s+/g, ' ');
    const workaround = advisory.split('## Workaround\n')[1]?.split('\n## ')[0]?.replace(/\s+/g, ' ');
    expect.soft(failure).toContain('At exact coincidence, the axle and permanent point load produce a single combined shear jump.');
    expect.soft(failure).toContain('The shear between them has one-sided limits as the axle approaches or passes the load.');
    expect.soft(failure).not.toContain('the cut between coincident');
    expect.soft(workaround).toContain('both one-sided shear limits with the axle just before and just after the permanent point load');
  });

  it('SA-2026-129 coincidence has a combined jump in the linked results record', () => {
    const record = readFileSync(new URL('../results-changes/2026-11-moving-axle-joints.md', advisoryDirectory), 'utf8');
    expect.soft(record).toContain('At exact coincidence, the axle and permanent point load produce a single combined shear jump.');
    expect.soft(record).toContain('the shear between the two loads as the axle approaches or passes the permanent point load');
    expect.soft(record).not.toContain('the cut between the coincident loads');
  });

  const generatedCombinationsAdvisory = new URL(
    '../../../../../docs/advisories/SA-2026-122-generated-load-combinations.md',
    import.meta.url,
  );

  it('known wrong result: #2589 — requires rebuilding the results after manually correcting combinations', () => {
    const advisory = readFileSync(generatedCombinationsAdvisory, 'utf8');
    const workaround = advisory.split('## Workaround\n')[1]?.split('\n## ')[0]?.replace(/\s+/g, ' ');
    expect(workaround).toMatch(/enter them directly in the affected combinations.*Rebuild affected composite cases.*Rerun the affected analyses, rebuild the envelopes.*repeat dependent design checks before using the results/);
  });

  it('known wrong result: #2589 — excludes already-empty obsolete cases from regenerated combinations', () => {
    const advisory = readFileSync(generatedCombinationsAdvisory, 'utf8');
    const recovery = advisory.split('## What to do with results you already have\n')[1]?.split('\n## ')[0]?.replace(/\s+/g, ' ');
    expect(recovery).toMatch(/already empty.*0\.6\.4.*Remove confirmed obsolete empty cases from the project's load-case list.*Keep intentional empty alternatives.*Reapply affected Auto Loads plans.*regenerate affected combinations.*Verify that the regenerated combinations exclude every obsolete case ID/);
  });

  it.each<[PublicLocale, string, string]>([
    ['en', 'High', 'Draft: local fix awaiting review and release'],
    ['es', 'Alta', 'Borrador: corrección local pendiente de revisión y publicación'],
    ['pt', 'Alta', 'Rascunho: correção local aguardando revisão e lançamento'],
    ['de', 'Hoch', 'Entwurf: lokale Korrektur wartet auf Prüfung und Veröffentlichung'],
    ['fr', 'Haute', 'Brouillon : correction locale en attente de revue et de publication'],
    ['tr', 'Yüksek', 'Taslak: yerel düzeltme inceleme ve yayın bekliyor'],
  ])('known wrong result: #1846 — %s: lists SA-2026-060 as a pending draft', (locale, severity, draftStatus) => {
    const blocks = post!.i18n[locale]!.blocks;
    const summary = blocks.find((b) => b.k === 'table') as Extract<Block, { k: 'table' }>;
    const status = blocks.find((b) => b.k === 'note') as Extract<Block, { k: 'note' }>;
    const row = summary.rows.find((r) => r[0] === 'SA-2026-060');
    expect(row, `${locale}: SA-2026-060 missing`).toBeDefined();
    expect(row![2]).toBe(severity);
    expect(row![3]).toBe(draftStatus);
    expect(status.t).toContain(`SA-2026-060 — ${draftStatus}.`);
  });

  it.each<[PublicLocale, string, string]>([
    ['en', 'High', 'Draft: local fix awaiting review and release'],
    ['es', 'Alta', 'Borrador: corrección local pendiente de revisión y publicación'],
    ['pt', 'Alta', 'Rascunho: correção local aguardando revisão e lançamento'],
    ['de', 'Hoch', 'Entwurf: lokale Korrektur wartet auf Prüfung und Veröffentlichung'],
    ['fr', 'Haute', 'Brouillon : correction locale en attente de revue et de publication'],
    ['tr', 'Yüksek', 'Taslak: yerel düzeltme inceleme ve yayın bekliyor'],
  ])('known wrong result: #1943 — %s: lists SA-2026-062 as a pending draft', (locale, severity, draftStatus) => {
    const blocks = post!.i18n[locale]!.blocks;
    const summary = blocks.find((b) => b.k === 'table') as Extract<Block, { k: 'table' }>;
    const status = blocks.find((b) => b.k === 'note') as Extract<Block, { k: 'note' }>;
    const row = summary.rows.find((r) => r[0] === 'SA-2026-062');
    expect(row, `${locale}: SA-2026-062 missing`).toBeDefined();
    expect(row![2]).toBe(severity);
    expect(row![3]).toBe(draftStatus);
    expect(status.t).toContain(`SA-2026-062 — ${draftStatus}.`);
  });

  it.each<[PublicLocale, string, string]>([
    ['en', 'Medium', 'Draft: fix not yet merged or deployed'],
    ['es', 'Media', 'Borrador: corrección aún no integrada ni publicada'],
    ['pt', 'Média', 'Rascunho: correção ainda não integrada nem publicada'],
    ['de', 'Mittel', 'Entwurf: Korrektur noch nicht zusammengeführt oder veröffentlicht'],
    ['fr', 'Moyenne', 'Brouillon : correction pas encore fusionnée ni publiée'],
    ['tr', 'Orta', 'Taslak: düzeltme henüz birleştirilmedi veya yayınlanmadı'],
  ])('known wrong result: #1888 — %s: lists SA-2026-057 as a pending draft', (locale, severity, draftStatus) => {
    const blocks = post!.i18n[locale]!.blocks;
    const summary = blocks.find((b) => b.k === 'table') as Extract<Block, { k: 'table' }>;
    const status = blocks.find((b) => b.k === 'note') as Extract<Block, { k: 'note' }>;
    const row = summary.rows.find((r) => r[0] === 'SA-2026-057');
    expect(row, `${locale}: SA-2026-057 missing`).toBeDefined();
    expect(row![2]).toBe(severity);
    expect(row![3]).toBe(draftStatus);
    expect(status.t).toContain(`SA-2026-057 — ${draftStatus}.`);
  });

  it('known wrong result: #1782 — lists every advisory in every written language', () => {
    expect(post).toBeTruthy();
    const directory = new URL('../../../../../docs/advisories/', import.meta.url);
    const files = readdirSync(directory)
      .flatMap(file => /^(SA-\d{4}-\d{3})-/.exec(file)?.[1] ?? []);
    const index = readFileSync(new URL('README.md', directory), 'utf8');
    const resultsEntries = Array.from(index.matchAll(/\[(SA-\d{4}-\d{3})\]\(\.\.\/results-changes\//g), entry => entry[1]!);
    const ids = [...new Set([...files, ...resultsEntries])].sort();
    const releaseNotes = readFileSync(new URL('../../../../../docs/releases/v0.6.2.md', import.meta.url), 'utf8');
    const fixed = Array.from(releaseNotes.matchAll(/^\| \[(SA-\d{4}-\d{3})\]\(\.\.\/([^)]*)\)/gm), entry => ({
      id: entry[1]!,
      evidence: entry[2]!,
    }));

    const fixedStatuses: Record<PublicLocale, string> = {
      en: 'Fixed in 0.6.2',
      es: 'Corregido en 0.6.2',
      pt: 'Corrigido em 0.6.2',
      de: 'Behoben in 0.6.2',
      fr: 'Corrigé dans 0.6.2',
      tr: '0.6.2 sürümünde düzeltildi',
      hu: 'Javítva a 0.6.2 verzióban',
      it: 'Risolto nella 0.6.2',
      zh: '已在 0.6.2 中修复',
      nl: 'Verholpen in 0.6.2',
      ru: 'Исправлено в 0.6.2',
      id: 'Diperbaiki di 0.6.2',
      ja: '0.6.2 で修正済み',
      vi: 'Đã sửa trong 0.6.2',
      ko: '0.6.2에서 수정됨',
      pl: 'Poprawiono w 0.6.2',
    };
    const fixedIds = fixed.map(({ id }) => id).sort();
    const november20 = readdirSync(directory).filter(file => /^SA-2026-09[1-5]-/.test(file));
    expect(november20.map(file => file.slice(0, 11)).sort()).toEqual(['SA-2026-091', 'SA-2026-092', 'SA-2026-093', 'SA-2026-094', 'SA-2026-095']);
    for (const file of november20) {
      expect(index).toContain(`| [${file.slice(0, 11)}](${file}) |`);
    }

    for (const locale of new Set<PublicLocale>([...REQUIRED, 'hu'])) {
      const body = post!.i18n[locale] ?? (locale === 'hu' ? huAdvisories : undefined);
      expect(body, `${locale}: advisory post`).toBeDefined();
      const blocks = body!.blocks;
      const summary = blocks.find((b) => b.k === 'table') as Extract<Block, { k: 'table' }>;
      expect(summary.rows.map((r) => r[0]).sort(), `${locale}: advisory list`).toEqual(ids);
      expect(summary.rows.filter((r) => r[3]?.includes('0.6.2')).map((r) => r[0]).sort(), `${locale}: 0.6.2 statuses`)
        .toEqual(fixedIds);
      for (const file of november20) {
        const id = file.slice(0, 11);
        const status = summary.rows.find((r) => r[0] === id)?.[3];
        expect(status, `${locale}: ${id} status`).toBeTruthy();
        expect(blocks.filter((b) => b.k === 'note' && b.t.startsWith(`${id} — `)), `${locale}: ${id} note`)
          .toEqual([{ k: 'note', t: `${id} — ${status}${(locale === 'zh' || locale === 'ja') ? '。' : '.'}` }]);
        expect(blocks.filter((b) => b.k === 'ext' && b.label === id), `${locale}: ${id} evidence`)
          .toEqual([expect.objectContaining({ href: `https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/${file}` })]);
      }
      for (const { id, evidence } of fixed) {
        const status = fixedStatuses[locale];
        expect(summary.rows.find((r) => r[0] === id)?.[3], `${locale}: ${id} status`).toBe(status);
        expect(blocks.filter((b) => b.k === 'note' && b.t.startsWith(`${id} — `)), `${locale}: ${id} note`)
          .toEqual([{ k: 'note', t: `${id} — ${status}${(locale === 'zh' || locale === 'ja') ? '。' : '.'}` }]);
        expect(blocks.filter((b) => b.k === 'ext' && b.label === id), `${locale}: ${id} evidence`)
          .toEqual([expect.objectContaining({ href: `https://github.com/lambdaclass/stabileo/blob/main/docs/${evidence}` })]);
      }
    }
  });

  it.each<[PublicLocale, string, string]>([
    ['en', 'Low', 'Fixed after 0.5.0; on stabileo.com since 9 November 2026'],
    ['es', 'Baja', 'Corregido después de 0.5.0; en stabileo.com desde el 9 de noviembre de 2026'],
    ['pt', 'Baixa', 'Corrigido depois da 0.5.0; em stabileo.com desde 9 de novembro de 2026'],
    ['de', 'Niedrig', 'Behoben nach 0.5.0; auf stabileo.com seit dem 9. November 2026'],
    ['fr', 'Faible', 'Corrigé après 0.5.0 ; sur stabileo.com depuis le 9 novembre 2026'],
    ['tr', 'Düşük', "0.5.0'dan sonra düzeltildi; 9 Kasım 2026'dan beri stabileo.com'da"],
    ...(__PUBLIC_FEATURES__.research ? [['hu', 'Alacsony', '0.5.0 után javítva; 2026. november 9. óta a stabileo.com-on'] as [PublicLocale, string, string]] : []),
  ])('%s: publishes SA-2026-049 through 053 as fixed and retains 053’s low severity', (locale, severity, fixedStatus) => {
    const blocks = post!.i18n[locale]!.blocks;
    const summary = blocks.find((b) => b.k === 'table') as Extract<Block, { k: 'table' }>;
    const status = blocks.find((b) => b.k === 'note') as Extract<Block, { k: 'note' }>;
    for (const number of ['049', '050', '051', '052', '053']) {
      const id = `SA-2026-${number}`;
      const row = summary.rows.find((r) => r[0] === id);
      expect(row, `${locale}: ${id} missing`).toBeDefined();
      expect(row![3], `${locale}: ${id} status`).toBe(fixedStatus);
      expect(status.t).toContain(id);
    }
    expect(summary.rows.find((r) => r[0] === 'SA-2026-053')![2]).toBe(severity);
  });

  it.each<[PublicLocale, string, string]>([
    ['en', 'High', 'Draft: fix not yet merged or deployed'],
    ['es', 'Alta', 'Borrador: corrección aún no integrada ni publicada'],
    ['pt', 'Alta', 'Rascunho: correção ainda não integrada nem publicada'],
    ['de', 'Hoch', 'Entwurf: Korrektur noch nicht zusammengeführt oder veröffentlicht'],
    ['fr', 'Élevée', 'Brouillon : correction pas encore fusionnée ni publiée'],
    ['tr', 'Yüksek', 'Taslak: düzeltme henüz birleştirilmedi veya yayınlanmadı'],
  ])('known wrong result: #1753 — %s: lists SA-2026-054 as a high-severity draft in the summary and status note', (locale, severity, draftStatus) => {
    const blocks = post!.i18n[locale]!.blocks;
    const summary = blocks.find((b) => b.k === 'table') as Extract<Block, { k: 'table' }>;
    const row = summary.rows.find((r) => r[0] === 'SA-2026-054');
    expect(row, `${locale}: linear-stiffness advisory missing`).toBeDefined();
    expect(row!.slice(2)).toEqual([severity, draftStatus]);
    const status = blocks.find((b) => b.k === 'note') as Extract<Block, { k: 'note' }>;
    expect(status.t).toContain(`SA-2026-054 — ${draftStatus}.`);
  });

  it.each<[PublicLocale, string]>([
    ['en', 'Draft: unresolved; no fix merged or deployed'],
    ['es', 'Borrador: sin resolver; ninguna corrección integrada ni publicada'],
    ['pt', 'Rascunho: não resolvido; nenhuma correção integrada nem publicada'],
    ['de', 'Entwurf: ungelöst; keine Korrektur integriert oder veröffentlicht'],
    ['fr', 'Brouillon : non résolu ; aucun correctif intégré ni déployé'],
    ['tr', 'Taslak: çözülmedi; hiçbir düzeltme birleştirilmedi veya yayımlanmadı'],
  ])('%s: lists SA-2026-056 as a pending draft', (locale, draftStatus) => {
    const blocks = post!.i18n[locale]!.blocks;
    const summary = blocks.find((b) => b.k === 'table') as Extract<Block, { k: 'table' }>;
    const status = blocks.find((b) => b.k === 'note') as Extract<Block, { k: 'note' }>;
    const row = summary.rows.find((r) => r[0] === 'SA-2026-056');
    expect(row, `${locale}: SA-2026-056 missing`).toBeDefined();
    expect(row![3]).toBe(draftStatus);
    expect(status.t).toContain(`SA-2026-056 — ${draftStatus}.`);
  });

  it('quotes each documented case exactly as its advisory states it', () => {
    // Correct / reported, per advisory, as each advisory's documented-case table states it
    // (docs/advisories/SA-2026-*.md).
    const cases = post!.i18n.en.blocks.filter((b) => b.k === 'table')[1] as Extract<Block, { k: 'table' }>;
    expect(cases.rows.map((r) => [r[0], r[2], r[3]])).toEqual([
      ['SA-2026-024', '65.61', '56.01'],
      ['SA-2026-023', '78.57', '101.57'],
      ['SA-2026-013', '35.0', '0'],
      ['SA-2026-014', '176.47', '424.3'],
      ['SA-2026-015', '5.18', '4.34'],
      ['SA-2026-011', '0', '-14.4'],
      ['SA-2026-017', '124', '84'],
      ['SA-2026-008', '1.00', '0.81'],
      ['SA-2026-007', '2993', '5860'],
      ['SA-2026-006', '0.92', '2.52'],
      ['SA-2026-005', '-56.67', '-41.67'],
      ['SA-2026-019', '14.04', '9.76'],
      ['SA-2026-012', '1012.5', '101250'],
      ['SA-2026-016', '-7.29', '-6.18'],
      ['SA-2026-018', '0', '101'],
      ['SA-2026-020', '158.2', '182.7'],
      ['SA-2026-009', '1.000', '1.225'],
    ]);
  });
});

describe('translations added as files', () => {
  const item = () => ({ slug: 'a-post', i18n: { en: { title: 'en' }, es: { title: 'es' }, pt: { title: 'pt' } } as Localized<{ title: string }> });

  it('attach to the item their file names', () => {
    const post = findPost('safety-advisories')!;
    expect(inLocale(post.i18n, 'de')).toBe(safetyAdvisoriesDe);
    expect(inLocale(post.i18n, 'de')).not.toBe(post.i18n.en);
    const unnamed = item();
    addTranslations([unnamed], (p) => p.slug);
    expect(inLocale(unnamed.i18n, 'de').title).toBe('en');
  });

  it('refuse a translation written inline instead of as a file', () => {
    const post = item();
    (post.i18n as Record<string, { title: string }>).de = { title: 'de' };
    expect(() => addTranslations([post], (p) => p.slug)).toThrow('inline blog translation must be a file: de/a-post');
  });
});

it.each([
  ['en', 'Mechanism modes detected', 'Unconstrained degrees of freedom'],
  ['it', 'Modi di meccanismo rilevati', 'Gradi di libertà non vincolati'],
] as const)('%s counts the unrestrained frame coordinates separately from the mechanism', (locale, modes, coordinates) => {
  const post = findPost('conceptual-side-advanced-tools')!;
  const rows = post.i18n[locale]!.blocks.flatMap(block => block.k === 'table' ? block.rows : []);
  const result = (label: string) => rows.find(row => row[1] === label)?.[2];
  expect(result(modes)).toBe('1');
  expect(result(coordinates)).toBe(String(3 * 3 - 3));
});

it.each([
  ['en', '.', 'the minimum', 'strength'],
  ['it', ',', 'il minimo', 'la resistenza'],
] as const)('%s sizes the four bending examples at the depth shown for the illustrated bars', (locale, decimal, minimum, strength) => {
  const post = findPost('verificacion-flexion-cirsoc-201')!;
  const table = post.i18n[locale]!.blocks.find(block => block.k === 'table' && block.head.includes('As,min [cm²]'));
  if (table?.k !== 'table') throw new Error('Missing minimum-steel table');
  expect(table.rows).toEqual([
    ['15', '1.13', '2.38', minimum], ['30', '2.30', '2.38', minimum],
    ['60', '4.76', '2.38', strength], ['90', '7.43', '2.38', strength],
  ].map(row => row.map(cell => cell.replace('.', decimal))));
});

const reinforcementRequired: Record<PublicLocale, string> = {
  en: 'at least 4/3 of the reinforcement required there by analysis',
  es: 'al menos 4/3 de la armadura requerida allí por el análisis',
  pt: 'pelo menos 4/3 da armadura exigida pela análise',
  de: 'mindestens das 4/3-Fache der dort rechnerisch erforderlichen Bewehrung',
  fr: 'au moins 4/3 de l’armature requise à cet endroit par le calcul',
  hu: 'az ott számítás szerint szükséges vasalás legalább 4/3-a',
  it: 'almeno 4/3 dell’armatura richiesta dall’analisi',
  tr: 'analizle gereken donatının en az 4/3’ü',
  zh: '不少于各自分析所需面积的 4/3',
  nl: 'ten minste 4/3 van de volgens de analyse vereiste wapening',
  ru: 'не менее 4/3 армирования, требуемого по расчёту',
  id: 'sekurang-kurangnya 4/3 tulangan yang diperlukan menurut analisis',
  ja: '解析で必要な鉄筋の 4/3 以上',
  vi: 'ít nhất 4/3 lượng cốt thép mà phân tích yêu cầu',
  ko: '해석으로 필요한 철근량의 4/3 이상',
  pl: 'co najmniej 4/3 zbrojenia wymaganego z obliczeń',
};

function checkCrossover(note: Block, locale: PublicLocale = 'en') {
  checkCrossoverTokens(note.k === 'p' ? note.t : '');
  expect(note.k === 'p' && note.t).toContain(reinforcementRequired[locale]);
}

function checkCrossoverTokens(text: string) {
  expect(text).toMatch(/Mu = 31[.,]1 kN·m(?![\p{L}\p{N}·/^²³])/u);
  expect(text).toMatch(/§9\.6\.1\.2(?!\d|\.\d).*§9\.6\.1\.3(?!\d|\.\d).*(?<!\d)4\/3(?![\d/]|[.,]\d)/);
}

it('known wrong result: #2595 — detects the obsolete reinforcement crossover', () => {
  const note = { k: 'p', t: 'Mu = 31.1 kN·m. §9.6.1.2, §9.6.1.3: at least 4/3 of the reinforcement required there by analysis' } as const;
  checkCrossover(note);
  expect(() => checkCrossover({ ...note, t: note.t.replace('31.1', '31.5') })).toThrow();
  expect(() => checkCrossover(note, 'nl')).toThrow();
});

it.each(['en', 'es', 'pt', 'de', 'fr', 'hu', 'it', 'tr', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'] as const)(
  'known wrong result: #2595 — %s states the minimum reinforcement assumption at the crossover',
  locale => {
    const blocks = findPost('verificacion-flexion-cirsoc-201')!.i18n[locale]!.blocks;
    const table = blocks.findIndex(block => block.k === 'table' && block.head.some(cell => /^As,m[ií]n \[cm²\]$/.test(cell)));
    expect(table).toBeGreaterThanOrEqual(0);
    const note = blocks[table + 1];
    checkCrossover(note, locale);
  },
);

it('The thick-wall case has a numeric ratio and a qualified description', () => {
  const table = findPost('torsion-bredt-saint-venant')!.i18n.nl!.blocks.find(b => b.k === 'table')!;
  expect(table.rows.at(-1)?.slice(0, 2)).toEqual(['0,50', 'wand van 25,0 mm (dikwandig)']);
});

it('The Dutch three-roller example distinguishes free coordinates from mechanism modes', () => {
  const blocks = findPost('conceptual-side-advanced-tools')!.i18n.nl!.blocks;
  const rows = blocks.flatMap(block => block.k === 'table' ? block.rows : []);
  expect(rows).toContainEqual(['3 · Stijfheidsmatrix', 'Gedetecteerde mechanismevormen', '1']);
  expect(rows).toContainEqual(['3 · Stijfheidsmatrix', 'Onverhinderde vrijheidsgraden', String(3 * 3 - 3)]);
});

it('known wrong result: #2613 — rejects an upper bound on reinforcement in the minimum-area exception', () => {
  const good = findPost('verificacion-flexion-cirsoc-201')!.i18n.en!.blocks.find(b => b.k === 'p' && b.t.includes('§9.6.1.3'));
  if (good?.k !== 'p') throw new Error('Missing reinforcement exception');
  checkCrossover(good);
  expect(() => checkCrossover({ ...good, t: good.t.replace('at least', 'at most') })).toThrow();
});

it('known wrong result: #2613 — the crossover exception uses the reinforcement required by analysis', () => {
  const good = 'Mu = 31.1 kN·m. §9.6.1.2. §9.6.1.3: at least 4/3 of the reinforcement required there by analysis.';
  checkCrossover({ k: 'p', t: good });
  for (const wrong of [good.replace('31.1', '31.5'), good.replace('reinforcement required there by analysis', 'minimum reinforcement')]) {
    expect(() => checkCrossover({ k: 'p', t: wrong })).toThrow();
  }
});

it.each([['kN·m', 'kN·mm'], ['4/3', '4/30']])(
  'known wrong result: #2595 — rejects a malformed crossover token %s', (token, invalid) => {
    const good = 'Mu = 31.1 kN·m. §9.6.1.2. §9.6.1.3: at least 4/3 of the reinforcement required there by analysis.';
    checkCrossover({ k: 'p', t: good });
    expect(() => checkCrossoverTokens(good.replace(token, invalid))).toThrow();
  });

const minimumSteelException = {
  it: /solo se tutte le sezioni contengono almeno 4\/3 dell’armatura richiesta dall’analisi in quella sezione/,
  en: /only if every section provides at least 4\/3 of the reinforcement required there by analysis/,
  es: /solo se aplica si en todas las secciones se dispone al menos 4\/3 de la armadura requerida allí por el análisis/,
  pt: /só se aplica se todas as seções tiverem pelo menos 4\/3 da armadura exigida pela análise naquela seção/,
  de: /gilt nur, wenn in jedem Querschnitt mindestens das 4\/3-Fache der dort rechnerisch erforderlichen Bewehrung vorhanden ist/,
  fr: /ne s’applique que si chaque section contient au moins 4\/3 de l’armature requise à cet endroit par le calcul/,
  hu: /csak akkor alkalmazható, ha minden keresztmetszetben rendelkezésre áll az ott számítás szerint szükséges vasalás legalább 4\/3-a/,
  tr: /ancak her kesitte o kesit için analizle gereken donatının en az 4\/3’ü sağlanırsa/,
  zh: /仅在所有截面提供的钢筋面积均不少于各自分析所需面积的 4\/3 时适用/,
  nl: /alleen als in elke doorsnede ten minste 4\/3/,
  ru: /применимо, только если каждое сечение имеет не менее 4\/3 армирования, требуемого по расчёту там/,
  id: /hanya berlaku jika setiap penampang menyediakan sekurang-kurangnya 4\/3 tulangan yang diperlukan menurut analisis/,
  ja: /すべての断面に、その位置で解析で必要な鉄筋の 4\/3 以上が配置されている場合だけです/,
  vi: /chỉ áp dụng nếu mọi tiết diện bố trí ít nhất 4\/3 lượng cốt thép mà phân tích yêu cầu ở đó/,
  ko: /모든 단면이 그곳에서 해석으로 필요한 철근량의 4\/3 이상을 제공할 때만 적용됩니다/,
  pl: /ma zastosowanie tylko wtedy, gdy każdy przekrój ma co najmniej 4\/3 zbrojenia wymaganego z obliczeń/,
};
it.each(Object.keys(minimumSteelException) as PublicLocale[])('known wrong result: #2613 — minimum steel exception applies to the whole beam in %s', locale => {
  const blocks = findPost('verificacion-flexion-cirsoc-201')!.i18n[locale]!.blocks;
  const paragraph = blocks.find(b => b.k === 'p' && b.t.includes('§9.6.1.3'));
  expect(paragraph?.k === 'p' && paragraph.t).toMatch(minimumSteelException[locale]);
});

it('known wrong result: #2595 — the exception depends on reinforcement required by analysis', () => {
  expect('only if every section provides at least 4/3 of the minimum reinforcement').not.toMatch(minimumSteelException.en);
});

it.each(['2', '3'])('known wrong result: #2613 — an extra digit changes minimum-steel clause %s', clause => {
  const correct = 'Mu = 31.1 kN·m. §9.6.1.2. §9.6.1.3: at least 4/3 of the reinforcement required there by analysis.';
  expect(() => checkCrossoverTokens(correct.replace('§9.6.1.' + clause, '§9.6.1.' + clause + '0'))).toThrow();
});

it('known wrong result: #2595 — reject length squared in the crossover moment unit', () => {
  expect(() => checkCrossoverTokens('Mu = 31.1 kN·m^2. §9.6.1.2. §9.6.1.3: at least 4/3 of the reinforcement required there by analysis.')).toThrow();
});

describe('the JEPA post keeps the archived study’s numbers', () => {
  const post = findPost('jepa-world-model-against-physics');

  it('quotes the wrong forecasts and the steel saved as the studies recorded them', () => {
    expect(numericCells(post!.i18n.en.blocks)).toEqual(['7101', '1743', '6907', '1779', '6924', '1831', '57.95', '56.66', '48.26']);
  });

  it('links each claim to its file at the archive tag', () => {
    const at = 'https://github.com/lambdaclass/stabileo';
    const file = (path: string) => `${at}/blob/research/jepa-trusses-2026-12/AI/${path}`;
    expect(post!.i18n.en.blocks.flatMap((b) => (b.k === 'ext' ? [b.href] : []))).toEqual([
      `${at}/tree/research/jepa-trusses-2026-12/AI`,
      file('arena/HYBRID.md#twelve-decisions-with-known-optima'),
      file('arena/HYBRID.md#switching-to-the-tree-when-progress-stalls'),
      file('arena/REWIRE.md#what-the-learned-search-contributed'),
      file('arena/REWIRE.md'),
      file('shed/SPATIAL.md'),
      file('arena/FLEET.md'),
      file('shed/EDIT_WORLD.md#results'),
    ]);
  });

  it('says that the shed layout found in six solves failed a later strength check', () => {
    const shed = post!.i18n.en.blocks.find((b) => b.k === 'p' && b.t.includes('6 solves instead of 66'));
    expect(shed && 't' in shed && shed.t).toContain('later ruled that layout out');
  });
});
