import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { billingTranslations } from '../i18n';
import { OFFER } from '../../offer/offer';

const catalog = readFileSync(new URL('../../../../../backend/apps/stabileo_billing/lib/stabileo_billing/catalog.ex', import.meta.url), 'utf8');

function sold(key: string) {
  const from = catalog.indexOf(`key: "${key}"`);
  expect(from, key).toBeGreaterThan(0);
  const entry = catalog.slice(from, from + 500);
  const number = (field: string) => Number(entry.match(new RegExp(`${field}: ([\\d_]+)`))![1].replaceAll('_', ''));
  return { amount: number('unit_amount'), credits: number('credits') };
}

it.each([OFFER.plan, ...OFFER.packs])('$key costs and grants on the public site what the server sells', ({ key, amount, credits }) => {
  expect(sold(key)).toEqual({ amount, credits });
});

it('names the plan screen in the refund policy as the app does, in every language', async () => {
  const { refundsPage } = await import('../../blog/pages/refunds');
  const { ensureBlogLocale } = await import('../../blog/translations.svelte');
  await import('../../blog/pages');
  for (const [locale, copy] of Object.entries(billingTranslations)) {
    await ensureBlogLocale(locale);
    expect(JSON.stringify(refundsPage.i18n[locale as 'en']), locale).toContain(copy['billing.open']);
  }
});
