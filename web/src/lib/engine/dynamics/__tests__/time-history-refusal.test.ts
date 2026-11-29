import { allDictFor } from '../../../i18n/locales/all';
import { registerFeatureDictionaries } from '../../../i18n/store.svelte';
import { beforeAll, describe, it, expect, vi } from 'vitest';
import { timeHistoryRefusal, modalMechanismRefusal } from '../time-history-refusal';
import { OFFERED_LOCALES } from '../../../i18n/offered';
import { teAt } from '../../../i18n/engine-text';

vi.mock('../../../i18n/offered', async importOriginal => {
  const offered = await importOriginal<typeof import('../../../i18n/offered')>();
  return { ...offered, OFFERED_LOCALES: [...new Set([...offered.OFFERED_LOCALES, 'hu', 'it', 'nl'])] };
});

function expectLocalized(key: string, locale: string, rendered: string, params: Record<string, string | number> = {}) {
  const template = allDictFor(locale)[key];
  expect(template, locale).toBeTruthy();
  if (typeof params.time === 'number') expect(rendered, locale).toContain(new Intl.NumberFormat(locale).format(params.time) + ' s');
  expect(rendered, locale).not.toBe(key);
  const expected = template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = params[name];
    return typeof value === 'number' ? new Intl.NumberFormat(locale).format(value) : value;
  });
  expect(rendered, locale).toBe(expected);
}

const refusalLocales = new Set([...OFFERED_LOCALES, 'hu']);

beforeAll(() => {
  registerFeatureDictionaries(Object.fromEntries([...refusalLocales].map(locale => [locale, allDictFor(locale)])));
});

const engineText = 'TH-NONFINITE: Time history: the response is not finite (NaN or infinite) from step 12 (t = 0.024 s); no result is returned';

describe('timeHistoryRefusal', () => {
  it('reads the step and time of the non-finite refusal', () => {
    expect(timeHistoryRefusal(engineText)).toEqual({ key: 'pro.th.refusal.nonFinite', params: { step: 12, time: 0.024 } });
  });

  it('reads the refusal of non-finite peak reactions, which has no step', () => {
    const m = timeHistoryRefusal('TH-NONFINITE: Time history: the reactions at the peak response are not finite (NaN or infinite); no result is returned');
    expect(m).toEqual({ key: 'pro.th.refusal.nonFiniteReactions' });
    for (const locale of refusalLocales) expectLocalized(m!.key, locale, teAt(m!, locale));
  });

  it('leaves every other engine error to be shown as it is', () => {
    expect(timeHistoryRefusal('Ground acceleration history contains non-finite values')).toBeNull();
  });

  it('is translated in every offered language, with the step and time in it', () => {
    const m = timeHistoryRefusal(engineText)!;
    for (const locale of refusalLocales) {
      const text = teAt(m, locale);
      expectLocalized(m.key, locale, text, { step: 12, time: 0.024 });
      expect(text, locale).toContain('12');
      expect(text, locale).toContain(new Intl.NumberFormat(locale).format(0.024) + ' s');
      expect(text, locale).not.toContain('{');
    }
  });
});

describe('the refusals of a singular mass', () => {
  const cases = [
    ['TH-MASSLESS-MECHANISM: Time history: part of the model has neither mass nor stiffness in some direction (a massless mechanism), so its motion is undetermined; no result is returned', 'pro.th.refusal.masslessMechanism'],
    ['TH-MASS-SINGULAR: Time history: the mass matrix is singular in a direction that combines several DOFs, so the state at t = 0 cannot be computed; no result is returned', 'pro.th.refusal.massSingular'],
  ] as const;
  for (const [text, key] of cases) {
    it(`maps ${key} and translates it in every offered language`, () => {
      const m = timeHistoryRefusal(text);
      expect(m).toEqual({ key });
      for (const locale of refusalLocales) expectLocalized(key, locale, teAt(m!, locale));
    });
  }
});

describe('modalMechanismRefusal', () => {
  const engineText = 'MODAL-MECHANISM: Modal analysis: the structure is a mechanism: 2 mode(s) with ω² zero to round-off or negative; one (ω² = -3.100e-12) moves node 7 along ux with no positive stiffness against it, so a release, hinge, missing support or negative stiffness lets part of the mass move freely. No modes are returned.';

  it('reads the count, the node and the direction', () => {
    expect(modalMechanismRefusal(engineText)).toEqual({ key: 'advanced.modalMechanism', params: { count: 2, node: 7, dof: 'ux' } });
  });

  it('is translated in every offered language, with the node in it', () => {
    const m = modalMechanismRefusal(engineText)!;
    for (const locale of refusalLocales) {
      const text = teAt(m, locale);
      expectLocalized(m.key, locale, text, { count: 2, node: 7, dof: 'ux' });
      expect(text, locale).toMatch(/(?<![ω\d])2(?!\d)/);
      expect(text, locale).toContain('7');
      expect(text, locale).toContain('ux');
      expect(text, locale).not.toContain('{');
    }
  });

  it('identifies a detected mechanism by its dominant component', () => {
    const text = 'MODAL-MECHANISM: ' + JSON.stringify({
      message: 'Modal analysis found a mechanism.',
      structuredDiagnostics: [{ code: 'modal_translation_mechanism', severity: 'error', nodeIds: [7], dofIndices: [0] }],
    });
    const message = modalMechanismRefusal(text);
    expect(message).toEqual({ key: 'advanced.modalTranslationMechanism', params: { node: 7, dof: 'ux' } });
    for (const locale of refusalLocales) {
      const translated = teAt(message!, locale);
      expectLocalized(message!.key, locale, translated, { node: 7, dof: 'ux' });
      expect(translated, locale).toContain('7');
      expect(translated, locale).toContain('ux');
      expect(translated, locale).not.toContain('{');
    }
  });

  it('leaves every other engine error alone', () => {
    expect(modalMechanismRefusal('Eigenvalue decomposition failed')).toBeNull();
  });
});

it('translates an unresolved positive modal frequency as stiffness conditioning', () => {
  const text = JSON.stringify({
    message: 'Modal analysis: stiffness conditioning prevents resolution of a positive mode.',
    structuredDiagnostics: [{ code: 'modal_stiffness_conditioning', severity: 'error' }],
  });
  expect(modalMechanismRefusal(text)).toEqual({ key: 'advanced.modalStiffnessConditioning', params: {} });
});

it.each(['nl', 'it'])('#2613 — the refusal oracle detects English fallback in %s', locale => {
  const key = 'pro.th.refusal.nonFiniteReactions';
  expectLocalized(key, locale, teAt({ key }, locale));
  expect(() => expectLocalized(key, locale, teAt({ key }, 'en'))).toThrow();
});

it('known wrong result: #2613 — a dropped time and unit invalidate a non-finite time-history refusal', () => {
  const key = 'pro.th.refusal.nonFinite';
  const params = { step: 12, time: 0.024 };
  const rendered = teAt({ key, params }, 'nl');
  expectLocalized(key, 'nl', rendered, params);
  const withoutTime = rendered.replace('0,024 s', '');
  expect(withoutTime).not.toBe(rendered);
  expect(() => expectLocalized(key, 'nl', withoutTime, params)).toThrow();
});
