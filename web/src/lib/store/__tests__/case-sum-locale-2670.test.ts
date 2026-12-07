import { describe, it, expect, afterEach } from 'vitest';
import { caseSumRefusalText, engineMessage } from '../case-sum';
import { setLocale, tAt, i18n } from '../../i18n/store.svelte';
import { localizeEngineText, translatorAt } from '../../i18n/engine-text';

const start = i18n.locale;
afterEach(() => setLocale(start));

describe('#2670 a sum refusal is read in the language it is shown in, engine text included', () => {
  const refusal = { kind: 'engine' as const, cases: ['D', 'L'], detail: 'Singular stiffness matrix — structure is a mechanism' };

  it('an English listing from a Spanish interface reads the engine reason in English', () => {
    setLocale('es');
    const text = caseSumRefusalText(refusal, translatorAt('en'));
    expect(text).toBe(tAt('caseSum.notSummed', 'en').replace('{cases}', 'D + L').replace('{reason}', tAt('svc.engine.mechanism', 'en')));
    expect(text).not.toContain(tAt('svc.engine.mechanism', 'es'));
  });

  it('a Spanish listing from an English interface reads it in Spanish', () => {
    setLocale('en');
    const text = caseSumRefusalText(refusal, translatorAt('es'));
    expect(text).toContain(tAt('svc.engine.mechanism', 'es'));
    expect(tAt('svc.engine.mechanism', 'es')).not.toBe(tAt('svc.engine.mechanism', 'en'));
  });

  it('the composite and unread refusals name their cases in the requested language', () => {
    setLocale('es');
    expect(caseSumRefusalText({ kind: 'composite', cases: ['L ref', 'S ref'] }, translatorAt('en'))).toBe(tAt('caseSum.composite', 'en').replace('{cases}', 'L ref, S ref'));
    expect(caseSumRefusalText({ kind: 'unread', cases: ['D', 'L'] }, translatorAt('en'))).toBe(tAt('caseSum.unread', 'en').replace('{cases}', 'D + L'));
  });

  it('an axial-joint refusal joins its axis labels in the requested language, not the interface\'s', async () => {
    const detail = 'the structure is a mechanism at nodes [2]: a translation of this joint leaves all attached trusses unstrained and satisfies the restraints (displacement components: X, Y)';
    const labels = (locale: 'en' | 'es') => new Intl.ListFormat(locale).format([tAt('kin.dof3dUx', locale), tAt('kin.dof3dUy', locale)]);
    expect(labels('en')).not.toBe(labels('es'));
    await setLocale('es');
    const english = caseSumRefusalText({ kind: 'engine', cases: ['D'], detail }, translatorAt('en'));
    expect(english).toContain(labels('en'));
    expect(english).not.toContain(labels('es'));
    await setLocale('en');
    const spanish = localizeEngineText(detail, translatorAt('es'));
    expect(spanish).toContain(labels('es'));
    expect(spanish).not.toContain(labels('en'));
  });

  it('a known-issue refusal the engine throws is stored raw and read in the requested language', async () => {
    const raw = JSON.stringify({ message: 'withheld', structuredDiagnostics: [{ code: 'known_issue', severity: 'error', phase: 'SH-MITC4-DISTORTION', value: 798, message: 'withheld' }] });
    const detail = engineMessage(new Error(raw));
    const sentence = (locale: 'en' | 'es') => `${tAt('knownIssue.SH-MITC4-DISTORTION', locale)} (#798)`;
    expect(sentence('en')).not.toBe(sentence('es'));
    await setLocale('es');
    expect(localizeEngineText(detail, translatorAt('en'))).toBe(sentence('en'));
    expect(caseSumRefusalText({ kind: 'engine', cases: ['D'], detail }, translatorAt('en'))).toBe(tAt('caseSum.notSummed', 'en').replace('{cases}', 'D').replace('{reason}', sentence('en')));
    await setLocale('en');
    expect(localizeEngineText(detail, translatorAt('es'))).toBe(sentence('es'));
    expect(localizeEngineText(detail)).toBe(sentence('en'));
  });
});

