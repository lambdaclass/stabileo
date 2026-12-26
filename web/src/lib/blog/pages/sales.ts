import { OFFER_PUBLISHED } from '../../offer/published';
import { inLocale, type Block } from '../types';
import type { PublicLocale } from '../../i18n/store.svelte';
import { refundsPage } from './refunds';

/** The headings that close the terms: changes, governing law and contact. */
const CLOSING = { '/terms': 3, '/privacy': 0 } as const;

/** The blocks of `/terms` and `/privacy` with their section on purchases, once the site announces what it sells. */
export function withSales(path: string, blocks: Block[], locale: PublicLocale, published = OFFER_PUBLISHED): Block[] {
  if (!published || (path !== '/terms' && path !== '/privacy')) return blocks;
  const added = inLocale(refundsPage.i18n, locale).sales[path === '/terms' ? 'terms' : 'privacy'];
  const headings = blocks.flatMap((block, i) => (block.k === 'h' ? [i] : []));
  const at = CLOSING[path] ? headings[headings.length - CLOSING[path]] : blocks.length;
  return [...blocks.slice(0, at), ...added, ...blocks.slice(at)];
}
