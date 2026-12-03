import { DED_HASH, encodeDed } from '../lib/utils/ded-link';

export const MAX_LINK = 16_000;

/** The link that opens a `.ded` in the app, whole, as opening the file would. */
export function researchLink(ded: string, mode: 'basic' | 'pro', product: string): { url: string; length: number } {
  const url = `${product}/app/${mode}${DED_HASH}${encodeDed(ded)}`;
  return { url, length: url.length };
}
