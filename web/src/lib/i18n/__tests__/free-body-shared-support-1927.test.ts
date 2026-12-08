import { describe, expect, it } from 'vitest';
import { ALL_DICTS } from '../locales/all';

const text = (locale: string) => (ALL_DICTS as Record<string, Record<string, string>>)[locale]?.['exam.explain.freeBody'];

const SHARED: Record<string, string> = {
  en: 'several bars share', es: 'varias barras', pt: 'várias barras', de: 'mehrere Stäbe',
  fr: 'plusieurs barres', tr: 'birden fazla çubuk', zh: '多根杆件', hu: 'több rúd',
  ar: 'عدة قضبان', hi: 'कई सदस्य', id: 'beberapa batang', it: 'più aste', ja: '複数の部材', ko: '여러 부재', ru: 'Если стержней несколько',
};

describe('known wrong result: #1927 — the free body explanation covers a support shared by several bars', () => {
  it.each(Object.keys(SHARED))('%s states the single-bar rule and the shared-support sum', (locale) => {
    expect(text(locale)).toBeDefined();
    for (const slot of ['{bar}', '{node}', '{dof}']) expect(text(locale)).toContain(slot);
    expect(text(locale)).toContain(SHARED[locale]);
  });

  it('says so in English in so many words', () => {
    expect(text('en')).toContain('When several bars share the support, the reaction plus the applied nodal force or couple equals the sum of the joint-on-bar actions on those bars.');
  });
});

it('French explanations read with any force label, not as \u201cdu effort tranchant\u201d', () => {
  const fr = (ALL_DICTS as Record<string, Record<string, string>>).fr!;
  for (const key of ['exam.explain.maxAbs', 'exam.explain.extremeMax', 'exam.explain.extremeMin']) {
    expect(fr[key]).toContain('{force}');
    expect(fr[key]).not.toMatch(/\bdu \{force\}/);
  }
});
