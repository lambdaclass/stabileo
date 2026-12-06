import { describe, it, expect } from 'vitest';
import { buildDeepIndex, searchDeep, type DeepIndex } from '../deep-search';

const index = (rows: Array<[dest: string, text: string]>): DeepIndex => ({
  rows: rows.map(([dest, text]) => ({ dest, text, folded: text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase() })),
});

describe('the command search over the panels\' texts', () => {
  it('finds a word in any form, accents aside, one hit per panel with the best text first', () => {
    const ix = index([
      ['physical', 'nervada o casetonada'],
      ['physical', 'Losas nervadas y casetonadas, alveolares y colaborantes; ábacos y capiteles, cada una con su verificación'],
      ['building', 'Escalera'],
      ['advanced', 'Análisis de segundo orden: el equilibrio se plantea en la estructura deformada'],
      ['diagnostics', 'Los efectos de segundo orden indican inestabilidad estructural'],
    ]);
    expect(searchDeep(ix, 'casetonado')).toEqual([{ dest: 'physical', snippet: 'nervada o casetonada' }]);
    expect(searchDeep(ix, 'ESCALERAS').map((h) => h.dest)).toEqual(['building']);
    expect(searchDeep(ix, 'segundo orden').map((h) => h.dest).sort()).toEqual(['advanced', 'diagnostics']);
    expect(searchDeep(ix, 'analisis').map((h) => h.dest)).toEqual(['advanced']);
  });

  it('waits for three letters and costs nothing without an index', () => {
    const ix = index([['building', 'Escalera']]);
    expect(searchDeep(ix, 'es')).toEqual([]);
    expect(searchDeep(null, 'escalera')).toEqual([]);
  });

  it('indexes the texts of the panels it leads to, and nothing it has no panel for', () => {
    const ix = buildDeepIndex();
    expect(ix.rows.length).toBeGreaterThan(1000);
    const dests = new Set(ix.rows.map((r) => r.dest));
    for (const d of ['building', 'physical', 'advanced', 'loads', 'code', 'diagnostics', 'tab:results']) expect(dests.has(d), d).toBe(true);
    expect(ix.rows.every((r) => !/\{[^}]*\}/.test(r.text))).toBe(true);
    expect(searchDeep(ix, 'stair').map((h) => h.dest)).toContain('building');
  });
});
