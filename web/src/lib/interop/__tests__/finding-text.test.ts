import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import en from '../../i18n/locales/en';
import { findingKey, FINDING_CODES } from '../finding-text';

const ROOT = join(import.meta.dirname, '..');

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? (d.name === '__tests__' ? [] : sources(join(dir, d.name))) : d.name.endsWith('.ts') ? [readFileSync(join(dir, d.name), 'utf8')] : []);
}

describe('every finding an interop reader or writer reports has words', () => {
  const codes = new Set(sources(ROOT).flatMap((s) => [...s.matchAll(/'((?:staad|staadOut|staadPatch|out|saf|safOut|ifc|ifcOut|revit|revitOut|tekla|teklaOut|ideaOut|csi|csiOut|etabs|etabsOut|interop)\.[a-zA-Z]+)'/g)].map((m) => m[1]!)));

  it('finds the codes in the sources', () => {
    expect(codes.size).toBeGreaterThan(30);
  });

  for (const code of codes) {
    if (code.startsWith('interop.f.') || code === 'staad.std' || code === 'csi.results' || code === 'interop.singleCaseCombinations' || !/^(staad|staadOut|staadPatch|out|saf|safOut|ifc|ifcOut|revit|revitOut|tekla|teklaOut|ideaOut|csi|csiOut|etabs|etabsOut|interop)\./.test(code)) continue;
    it(code, () => {
      expect(FINDING_CODES).toContain(code);
      expect(en[findingKey(code)]).toBeTypeOf('string');
    });
  }
});
