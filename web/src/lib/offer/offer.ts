/**
 * What the public site says is sold, in cents of a dollar. It has to equal the catalog the server sells from.
 * `name` is the commercial name; `key` is the server's identifier, stored on purchases, and never shown.
 */
export const OFFER = {
  currency: 'USD',
  plan: { key: 'pro', name: 'Stabileo+', amount: 2_000, credits: 1_000 },
  packs: [
    { key: 'credits_500', amount: 1_000, credits: 500 },
    { key: 'credits_1500', amount: 2_500, credits: 1_500 },
  ],
} as const;

export function offerPrice(amount: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency: OFFER.currency, currencyDisplay: 'code', minimumFractionDigits: 0 }).format(amount / 100);
}
