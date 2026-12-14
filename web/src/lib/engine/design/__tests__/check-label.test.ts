import { describe, it, expect } from 'vitest';
import { steelCheckLabel } from '../check-label';
import { allDictFor, completeLocales } from '../../../i18n/locales/all';

const FLEXURE = ['F.2', 'F.2.4b', 'F.3', 'F.4', 'F.5', 'F.6', 'F.7', 'F.7.12', 'F.8', 'F.9', 'F.10', 'F.10.4', 'F.11', 'F.12'];
const OTHER = ['D.1', 'D.2', 'E.2', 'E.3', 'E.4', 'E.5', 'E.6', 'E.7', 'G.2', 'G.6'];

describe('the name of a steel check on the member sheet', () => {
  it('is a written name for every clause the CIRSOC checker puts on a row, in every complete language', () => {
    for (const locale of completeLocales()) {
      const dict = allDictFor(locale);
      const t = (k: string) => dict[k] ?? allDictFor('en')[k] ?? k;
      for (const clause of [...FLEXURE, ...OTHER]) {
        const label = steelCheckLabel({ clause, titleKey: `check.steel.${clause}`, title: 'English title' }, t);
        expect(label, `${locale} ${clause}`).not.toMatch(/^(steel\.sheet|check\.steel)\./);
        expect(label, `${locale} ${clause}`).not.toBe('English title');
      }
    }
  });

  it('keeps the clause’s own wording first and falls back to the English title only when nothing is written', () => {
    const dict: Record<string, string> = { 'steel.sheet.check.F5': 'Slender web', 'check.steel.F.5': 'F.5 title', 'check.steel.F.7': 'Tubes' };
    const t = (k: string) => dict[k] ?? k;
    expect(steelCheckLabel({ clause: 'F.5', titleKey: 'check.steel.F.5', title: 'x' }, t)).toBe('Slender web');
    expect(steelCheckLabel({ clause: 'F.7.12', titleKey: 'check.steel.F.7.12', title: 'x' }, t)).toBe('Tubes');
    expect(steelCheckLabel({ clause: 'Z.1', titleKey: 'check.steel.Z.1', title: 'Fallback' }, t)).toBe('Fallback');
  });
});
