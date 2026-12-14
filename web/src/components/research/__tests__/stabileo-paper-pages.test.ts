import { afterEach, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import catalog from '../../../../../research/papers.json';
import { publicI18n, setLocale } from '../../../lib/i18n/store.svelte';
import { STABILEO_PAPER_PATHS, stabileoPaperPathOf } from '../../../lib/research/stabileo-paper-pages';
import { loadResearchDetail } from '../load-detail';
import { SOURCE_URL, STABILEO_PAPERS, paperNumber } from '../stabileo-research';
import { stabileoResearchStrings } from '../stabileo-research-i18n';
import { bibtex } from '../stabileo-papers/bibtex';
import { STABILEO_PAPER_CONTENT } from '../stabileo-papers/papers';
import { PAPER_LOCALES, type PaperCopy } from '../stabileo-papers/types';
import { paperUi } from '../stabileo-papers/ui';
import { webpSize } from '../../../../scripts/research-card';

const original = publicI18n.locale;
afterEach(() => setLocale(original));

const repo = (...segments: string[]) => new URL(`../../../../../${segments.join('/')}`, import.meta.url);
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const digits = (text: string) => (text.match(/\d+/g) ?? []).sort();
const strings = (copy: PaperCopy) => [copy.headline, copy.summary, ...copy.idea, ...copy.findings.flatMap((f) => [f.value, f.text]), copy.figureAlt, copy.figureCaption, ...copy.machine, ...copy.numerical, copy.limits];

const EXPLORERS = ['01', '04', '05', '06', '07', '08', '10', '11', '12', '14', '15', '16', '17', '19'];

async function page(path: string) {
  return (await loadResearchDetail(path))!;
}

it('loads each Stabileo paper page lazily from load-detail, in number order', async () => {
  expect(STABILEO_PAPER_CONTENT.map((p) => paperNumber(p.paperId))).toEqual(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19']);
  for (const path of STABILEO_PAPER_PATHS) expect(typeof (await page(path))).toBe('function');
});

it.each(STABILEO_PAPER_CONTENT)('$paperId is written in English, Spanish and Portuguese with the same numbers, and every string is filled', (p) => {
  const en = strings(p.copy.en);
  expect(Object.keys(p.copy).sort()).toEqual([...PAPER_LOCALES].sort());
  for (const locale of PAPER_LOCALES) {
    const copy = p.copy[locale];
    expect(copy.idea.length, locale).toBeGreaterThanOrEqual(2);
    expect(copy.findings.length, locale).toBeGreaterThanOrEqual(3);
    expect(copy.machine.length, locale).toBeGreaterThan(0);
    expect(copy.numerical.length, locale).toBeGreaterThan(0);
    const values = strings(copy);
    expect(values).toHaveLength(en.length);
    values.forEach((value, i) => {
      expect(value.trim(), `${locale}[${i}]`).not.toBe('');
      expect(digits(value), `${locale}[${i}]: ${value}`).toEqual(digits(en[i]));
      if (locale !== 'en' && /[A-Za-z]{3,}/.test(en[i])) expect(value, `${locale}[${i}]`).not.toBe(en[i]);
    });
  }
  for (const locale of PAPER_LOCALES) expect(Object.keys(paperUi[locale]).sort()).toEqual(Object.keys(paperUi.en).sort());
});

it.each(STABILEO_PAPER_CONTENT)('$paperId ships its figure at both widths in both formats, at the declared size', (p) => {
  for (const w of [800, 1600]) {
    for (const ext of ['avif', 'webp']) {
      const file = new URL(`../../../../public/screenshots/${p.figure.base}-${w}.${ext}`, import.meta.url);
      expect(existsSync(file), `${p.figure.base}-${w}.${ext}`).toBe(true);
    }
    const size = webpSize(readFileSync(new URL(`../../../../public/screenshots/${p.figure.base}-${w}.webp`, import.meta.url)));
    expect(size.width).toBe(w);
    expect(Math.abs(size.height - (p.figure.h * w) / p.figure.w)).toBeLessThanOrEqual(1);
  }
  expect(p.figure.base).toMatch(/^stabileo-papers\/p\d\d-[a-z-]+$/);
});

it.each(STABILEO_PAPER_CONTENT)('$paperId links its repository folder and its Lean library, which exist in this repository', (p) => {
  expect(existsSync(repo('research', 'papers', 'papers', p.folder)), p.folder).toBe(true);
  if (p.lean) expect(existsSync(repo('lean', p.lean)), p.lean).toBe(true);
  const entry = catalog.papers.find((e) => e.id === p.paperId)!;
  expect(!!p.lean).toBe((entry.dependencies as string[]).includes('Lean 4'));
});

it.each(STABILEO_PAPER_CONTENT)('$paperId renders the plain summary, the actions, the figure, the checks and the pager in every language', async (p) => {
  const Page = await page(stabileoPaperPathOf(p.paperId)!);
  const entry = catalog.papers.find((e) => e.id === p.paperId)!;
  const number = paperNumber(p.paperId);
  for (const locale of PAPER_LOCALES) {
    setLocale(locale);
    const t = paperUi[locale];
    const c = p.copy[locale];
    const body = render(Page).body.replace(/<!--[\s\S]*?-->/g, '').replace(/ class="svelte-[a-z0-9]+"/g, '').replace(/ svelte-[a-z0-9]+/g, '');
    expect(body).toContain(`<h1>${escape(c.headline)}</h1>`);
    expect(body).toContain(escape(c.summary));
    expect(body).toContain(escape(t.paperOf.replace('{n}', number)));
    expect(body).toContain(escape(stabileoResearchStrings[locale].tracks[STABILEO_PAPERS[entry.id].track]));
    expect(body.includes(escape(t.workingNote)), 'working preprint').toBe(number === '18');
    expect(body).toContain('Preprint · CC BY 4.0');
    expect(body).toContain(`<cite lang="en">${escape(entry.crossref.title)}</cite>`);
    expect(body).toContain(`href="https://doi.org/${entry.doi}"`);
    expect(body).toContain(`href="${SOURCE_URL}/papers/${p.folder}"`);
    expect(body).toContain(escape(p.lean ? t.codeLean : t.code));
    expect(body.includes(`href="https://github.com/lambdaclass/stabileo/tree/main/lean/${p.lean}"`)).toBe(!!p.lean);
    expect(body.includes(`sp-lean-badge`)).toBe(!!p.lean);
    expect(body).toContain(`href="/${locale}/blog/nineteen-papers-verified-structural-engineering/"`);
    expect(body).toContain(`href="/${locale}/autoresearch/"`);
    expect(body).toContain('class="sp-toc"');
    expect(body.includes(`href="#sp-explore"`)).toBe(EXPLORERS.includes(number));
    expect(body).toMatch(new RegExp(`<button type="button" class="btn btn-ghost btn-sm"[^>]*>${t.copyBibtex}</button>`));
    expect(body).toContain(escape(bibtex(entry)));
    for (const paragraph of c.idea) expect(body).toContain(`<p>${escape(paragraph)}</p>`);
    for (const f of c.findings) expect(body).toContain(`<li><strong>${escape(f.value)}</strong><span>${escape(f.text)}</span></li>`);
    expect(body).toContain(`alt="${escape(c.figureAlt)}"`);
    expect(body).toContain(`srcset="/screenshots/${p.figure.base}-800.avif 800w, /screenshots/${p.figure.base}-1600.avif 1600w"`);
    expect(body).toContain(escape(c.figureCaption));
    expect(body.includes(`<h2 id="sp-explore">${escape(t.explore)}</h2>`), 'explorer').toBe(EXPLORERS.includes(number));
    if (EXPLORERS.includes(number)) {
      expect(body).toMatch(/<div class="(?:ex|xp)">[\s\S]*(?:type="range"|aria-pressed=|<select)/);
      expect(body.indexOf('id="sp-explore"')).toBeLessThan(body.indexOf(`<h2>${escape(t.findings)}</h2>`));
    }
    for (const item of [...c.machine, ...c.numerical, c.limits, t.notDesign]) expect(body).toContain(escape(item));
    expect(body).toContain(`href="/${locale}/research/#stabileo-research"`);
    const at = STABILEO_PAPER_PATHS.indexOf(stabileoPaperPathOf(p.paperId)!);
    if (at > 0) expect(body).toContain(`href="/${locale}${STABILEO_PAPER_PATHS[at - 1]}/"`);
    if (at < STABILEO_PAPER_PATHS.length - 1) expect(body).toContain(`href="/${locale}${STABILEO_PAPER_PATHS[at + 1]}/"`);
  }
});

it('cites each paper as a Zenodo preprint in BibTeX with every author, the DOI and its URL', () => {
  const entry = catalog.papers.find((e) => e.id === 'carrone-2026-frictional-limit-analysis')!;
  expect(bibtex(entry)).toBe([
    '@misc{carrone2026frictionallimitanalysis,',
    '  author    = {Carrone, Federico and Chesta, Bautista and Kingston, Diego},',
    `  title     = {{${entry.crossref.title}}},`,
    '  year      = {2026},',
    '  publisher = {Zenodo},',
    '  note      = {Preprint},',
    '  doi       = {10.5281/zenodo.24876353},',
    '  url       = {https://doi.org/10.5281/zenodo.24876353}',
    '}',
  ].join('\n'));
});

it('quotes the audited headline numbers of each paper in English', () => {
  const text = (id: string) => strings(STABILEO_PAPER_CONTENT.find((p) => p.paperId === id)!.copy.en).join(' ');
  for (const n of ['S = c(1 − θ)·Fy·qy', 'θ = 0.2', 'five times']) expect(text('carrone-2026-first-yield-collapse')).toContain(n);
  for (const n of ['73.2%', '3.4%', '1.3% less steel', '24.4%', '0 of 149', '99,028', '99,082', '47 of 48', '#2740']) expect(text('carrone-2026-legendre-shear-envelopes')).toContain(n);
  for (const n of ['0.3685', '1/√2', '19', '4.8% to 61%', '147']) expect(text('carrone-2026-frictional-limit-analysis')).toContain(n);
  for (const n of ['55.7% to 63.1%', '2,384', '1,043', '1,341', '894', '62 proved declarations']) expect(text('carrone-2026-inelastic-pounding')).toContain(n);
  expect(text('carrone-2026-legendre-shear-envelopes')).toContain('no Lean 4 library');
  for (const n of ['Exactly 2', '1/2', '5.50302', '22.8%', '26.5%', '7.24×', '116 proved declarations']) expect(text('carrone-2026-rocking-overturning')).toContain(n);
  for (const n of ['0.37315', '16μ/π', '8μ/π', '1.90 to 1.97', '135 proved declarations']) expect(text('carrone-2026-friction-pendulum')).toContain(n);
  for (const n of ['+16.24%', '9.1%', '59.5%', '9.16°', '22.62°', '+24.3%', '31/15', '47 proved declarations']) expect(text('carrone-2026-geomechanics-limit-analysis')).toContain(n);
  for (const n of ['19.80%', 'v²/4', 'v²/8', 'about 8.6', 'about 1.5', '83 held-out', 'not a theorem', '76 proved theorems']) expect(text('carrone-2026-no-preview-isolation')).toContain(n);
  for (const n of ['ASCE 7-22 §12.12.2', 'EN 1998-1 §4.4.2.7', '1.20 and 1.24', '√2 times', '117 proved declarations']) expect(text('carrone-2026-seismic-separation')).toContain(n);
  for (const n of ['0.3873', '0.1894', 'reduced stationary contact model', 'remains open']) expect(text('carrone-2026-rigid-plastic-commutation')).toContain(n);
  for (const n of ['(m1 + m2)/m2', '11.23', '6.53', '69.8%', '149']) expect(text('carrone-2026-singular-stiffness-limits')).toContain(n);
  for (const n of ['2/(α + 1)', '2/3', '2.75', '149']) expect(text('carrone-2026-worst-case-seismic-energy')).toContain(n);
  for (const n of ['51.39%', '21.38%', '50,400', '245,889', '33.9 s', '213 proved declarations']) expect(text('carrone-2026-prager-synge-3d')).toContain(n);
  for (const n of ['3.05%', '15.26%', '80.13%', '36.57%', '57,000', '39 proved declarations']) expect(text('carrone-2026-fragility-envelopes')).toContain(n);
  for (const n of ['39.7%', '11/11', '0.40%', '40/7', '41 proved declarations']) expect(text('carrone-2026-certified-truss-optimization')).toContain(n);
  for (const n of ['8/8', '4/4', '2×', '53 proved declarations']) expect(text('carrone-2026-tensegrity-cables')).toContain(n);
  for (const n of ['12.7%', '1.113', 'Gumbel', '58 proved declarations']) expect(text('carrone-2026-rare-gap-buckling')).toContain(n);
  for (const n of ['⌊N/2⌋ + 1', 'max(2, ⌊N/2⌋)', '55 digits', 'known masses', '41 proved declarations']) expect(text('carrone-2026-spectral-load-capacity')).toContain(n);
  for (const n of ['52', '936', 'blind audit', '49 proved declarations', 'working preprint']) expect(text('carrone-2026-biaxial-torsion')).toContain(n);
});
