import { adConsent } from './ad-consent.svelte';
import { readVisit } from './visit';

export type PixelCookies = Partial<Record<'fbp' | 'fbc' | 'ttp' | 'ttclid' | 'twclid' | 'twpid', string>>;

function storedTwclid(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const stored: unknown = JSON.parse(decodeURIComponent(raw));
    const twclid = typeof stored === 'object' && stored !== null ? (stored as { twclid?: unknown }).twclid : undefined;
    return typeof twclid === 'string' && twclid ? twclid : undefined;
  } catch {
    return undefined;
  }
}

export function pixelCookies(doc: Pick<Document, 'cookie'> = document, search = location.search, now = Date.now()): PixelCookies {
  const cookie = (name: string) => doc.cookie.split('; ').find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
  const params = new URLSearchParams(search);
  const visit = readVisit(doc);
  const fbclid = params.get('fbclid');
  const found: PixelCookies = {
    fbp: cookie('_fbp'),
    fbc: cookie('_fbc') ?? (fbclid ? `fb.1.${now}.${fbclid}` : undefined),
    ttp: cookie('_ttp'),
    ttclid: params.get('ttclid') || cookie('ttclid') || visit.ttclid,
    twclid: params.get('twclid') || storedTwclid(cookie('_twclid')) || visit.twclid,
    twpid: cookie('_twpid'),
  };
  return Object.fromEntries(Object.entries(found).filter(([, value]) => value));
}

/** Empty without advertising consent: the backend sends the platforms nothing for an attribution without `consent`. */
export function adAttribution(): Record<string, unknown> {
  return adConsent.granted ? { consent: true, ...pixelCookies() } : {};
}
