/**
 * A link that carries a whole `.ded` project, compressed, in its fragment (`#ded=`), so it opens
 * exactly as the file would. The admin site makes them for projects shared for research, which
 * is why this stays free of the stores: the admin bundle must not reach them.
 */
import { deflateSync, strToU8, strFromU8 } from 'fflate';
import { inflateBounded } from './bounded-inflate';
import { fromB64Url, toB64Url } from './b64url';

export const DED_HASH = '#ded=';

export function encodeDed(text: string): string {
  return toB64Url(deflateSync(strToU8(text), { level: 9 }));
}

export function decodeDed(payload: string): string | null {
  try { return strFromU8(inflateBounded(fromB64Url(payload))); } catch { return null; }
}
