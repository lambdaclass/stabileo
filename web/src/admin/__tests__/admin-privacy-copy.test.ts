import { describe, expect, it } from 'vitest';
import '../../lib/i18n/full-dictionaries';
import { ApiError } from '../../lib/api/client';
import { privacyCopy, privacyErrorText } from '../privacy-copy';

const CODES = ['receipt_missing', 'answer_before_action', 'sends_unsettled', 'task_changed', 'items_changed', 'ledger_unavailable', 'service_held'];

describe('what the privacy inbox says of a refusal', () => {
  it.each(['en', 'es', 'pt'])('names each reason in %s, never the generic failure', (locale) => {
    const copy = privacyCopy(locale);
    const generic = privacyErrorText(new ApiError(500, 'internal', ''), copy);
    const texts = CODES.map((code) => privacyErrorText(new ApiError(409, code, ''), copy));
    expect(new Set([...texts, generic]).size).toBe(CODES.length + 1);
  });

  it('is written in each language, not left in English', () => {
    const en = privacyCopy('en').errors;
    for (const locale of ['es', 'pt']) {
      const errors = privacyCopy(locale).errors;
      expect(Object.keys(errors)).toEqual(Object.keys(en));
      for (const code of Object.keys(en)) expect(errors[code], code).not.toBe(en[code]);
    }
  });

  it.each(['en', 'es', 'pt'])('names what an erasure does with a subscription in %s', (locale) => {
    const copy = privacyCopy(locale);
    expect(copy.categories).toMatchObject({ subscriptions: expect.any(String), payments: expect.any(String) });
    expect(copy.actions).toMatchObject({ end: expect.any(String), unlink: expect.any(String) });
    expect(copy.warnings).toMatchObject({ subscription_ends_now: expect.any(String) });
  });

  it('says a date is impossible whichever field it was', () => {
    const copy = privacyCopy('en');
    for (const field of ['received_at', 'due_at', 'receipt_sent_at', 'answered_at'])
      expect(privacyErrorText(new ApiError(422, 'validation_error', '', { [field]: ['x'] }), copy)).toBe(copy.errors.date_invalid);
  });
});
