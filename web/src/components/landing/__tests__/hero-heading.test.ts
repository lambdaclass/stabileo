import { describe, expect, it } from 'vitest';
import { headingSentences } from '../hero-heading';

describe('the landing heading sentences', () => {
  it('splits at each full stop and keeps the text whole', () => {
    for (const text of ['Structural analysis with AI. Every result checked.', 'Análisis estructural con IA. Cada resultado, verificado.']) {
      const parts = headingSentences(text);
      expect(parts).toHaveLength(2);
      expect(parts.join('')).toBe(text);
    }
  });

  it('adds no space after a CJK full stop', () => {
    for (const text of ['AIによる構造解析。すべての結果を検証済み。', '借助 AI 的结构分析。每个结果都经过验证。']) {
      const parts = headingSentences(text);
      expect(parts).toHaveLength(2);
      expect(parts.join('')).toBe(text);
    }
  });

  it('splits without a lookbehind, which older Safari cannot parse', async () => {
    const { readFileSync } = await import('node:fs');
    const source = readFileSync(new URL('../hero-heading.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/\(\?<[=!]/);
  });

  it('leaves a heading of one sentence in one block', () => {
    expect(headingSentences('Structural analysis you can check.')).toEqual(['Structural analysis you can check.']);
  });
});
