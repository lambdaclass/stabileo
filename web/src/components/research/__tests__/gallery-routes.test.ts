import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { EXPERIMENTS } from '../experiments';
import { RESEARCH_PAPER_PATHS, RESEARCH_SECTION_PATHS, isResearchRoute } from '../locales';
import { STABILEO_PAPER_PAGES, STABILEO_PAPER_PATHS, STABILEO_PAPER_SLUGS, stabileoPaperPathOf } from '../../../lib/research/stabileo-paper-pages';
import { STABILEO_PAPER_CONTENT } from '../stabileo-papers/papers';
import { STABILEO_PAPERS, paperNumber } from '../stabileo-research';
import { publicPaths } from '../../../../scripts/public-paths';
import catalog from '../../../../../research/papers.json';

describe('research route coverage', () => {
  const page = readFileSync(resolve('src/components/research/load-detail.ts'), 'utf8');
  const routes = [...page.matchAll(/'(\/(?:research\/[^']+|autoresearch))':/g)].map((m) => m[1]);
  const runnable = EXPERIMENTS.map((e) => e.path);

  it('gives every live research route exactly one runnable card, Stabileo paper page or section page, and a prerender entry', async () => {
    expect(new Set(runnable).size).toBe(runnable.length);
    expect(new Set(STABILEO_PAPER_PATHS).size).toBe(STABILEO_PAPER_PATHS.length);
    expect(runnable.filter((p) => STABILEO_PAPER_PATHS.includes(p))).toEqual([]);
    expect(RESEARCH_SECTION_PATHS.filter((p) => runnable.includes(p) || STABILEO_PAPER_PATHS.includes(p))).toEqual([]);
    expect([...new Set(routes)].sort()).toEqual([...runnable, ...STABILEO_PAPER_PATHS, ...RESEARCH_SECTION_PATHS].sort());
    expect(RESEARCH_PAPER_PATHS).toEqual([...runnable, ...STABILEO_PAPER_PATHS]);
    const prerendered = (await publicPaths()).filter((p) => isResearchRoute(p));
    expect(prerendered.sort()).toEqual(['/research', ...runnable, ...STABILEO_PAPER_PATHS, ...RESEARCH_SECTION_PATHS].sort());
  });

  it.each(EXPERIMENTS)('$paperId has catalogue metadata and an existing thumbnail', (e) => {
    expect(catalog.papers.filter((p) => p.id === e.paperId)).toHaveLength(1);
    expect(e.thumbnail).not.toBe('');
    expect(e.thumbnailAlt).not.toBe('');
    expect(existsSync(resolve('public', e.thumbnail))).toBe(true);
  });

  it('keys each Stabileo paper page by its number and its catalogue id without the carrone-2026- prefix', () => {
    expect(STABILEO_PAPER_CONTENT.map((p) => stabileoPaperPathOf(p.paperId))).toEqual(STABILEO_PAPER_PATHS);
    expect(Object.keys(STABILEO_PAPER_SLUGS)).toHaveLength(STABILEO_PAPER_PATHS.length);
    for (const [number, slug] of STABILEO_PAPER_PAGES) {
      const id = `carrone-2026-${slug}`;
      expect(catalog.papers.filter((p) => p.id === id), id).toHaveLength(1);
      expect(Object.hasOwn(STABILEO_PAPERS, id), id).toBe(true);
      expect(paperNumber(id)).toBe(number);
      expect(EXPERIMENTS.some((e) => e.paperId === id)).toBe(false);
    }
    expect(stabileoPaperPathOf('carrone-2026-twentieth-paper')).toBeUndefined();
    expect(stabileoPaperPathOf('lee-frame-1968')).toBeUndefined();
  });
});
