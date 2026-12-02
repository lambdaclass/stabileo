import { describe, it, expect, afterEach } from 'vitest';
import { caseSumRefusalText } from '../case-sum';
import { setLocale, tAt, i18n } from '../../i18n/store.svelte';

const start = i18n.locale;
afterEach(() => setLocale(start));

describe('#2670 a sum refusal is read in the language it is shown in, engine text included', () => {
  const refusal = { kind: 'engine' as const, cases: ['D', 'L'], detail: 'Singular stiffness matrix — structure is a mechanism' };

  it('an English listing from a Spanish interface reads the engine reason in English', () => {
    setLocale('es');
    const text = caseSumRefusalText(refusal, (k) => tAt(k, 'en'));
    expect(text).toBe(tAt('caseSum.notSummed', 'en').replace('{cases}', 'D + L').replace('{reason}', tAt('svc.engine.mechanism', 'en')));
    expect(text).not.toContain(tAt('svc.engine.mechanism', 'es'));
  });

  it('a Spanish listing from an English interface reads it in Spanish', () => {
    setLocale('en');
    const text = caseSumRefusalText(refusal, (k) => tAt(k, 'es'));
    expect(text).toContain(tAt('svc.engine.mechanism', 'es'));
    expect(tAt('svc.engine.mechanism', 'es')).not.toBe(tAt('svc.engine.mechanism', 'en'));
  });

  it('the composite and unread refusals name their cases in the requested language', () => {
    setLocale('es');
    expect(caseSumRefusalText({ kind: 'composite', cases: ['L ref', 'S ref'] }, (k) => tAt(k, 'en'))).toBe(tAt('caseSum.composite', 'en').replace('{cases}', 'L ref, S ref'));
    expect(caseSumRefusalText({ kind: 'unread', cases: ['D', 'L'] }, (k) => tAt(k, 'en'))).toBe(tAt('caseSum.unread', 'en').replace('{cases}', 'D + L'));
  });
});
