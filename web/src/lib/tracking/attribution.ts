import { adConsent } from './ad-consent.svelte';
import { readVisit } from './visit';

export type PixelCookies = Partial<Record<'fbp' | 'fbc' | 'ttp' | 'ttclid' | 'twclid', string>>;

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
  // A later visit has no fbclid in its address and, if the pixel never wrote `_fbc`, no cookie either:
  // the stored visit keeps the ad's click, so an event days after the click is still tied to the ad.
  // One stored at exactly 200 characters was cut by an earlier version, and Meta cannot match it.
  const fbclid = params.get('fbclid') || (visit.fbclid?.length === 200 ? undefined : visit.fbclid);
  const clickedAt = params.get('fbclid') ? now : Date.parse(visit.first_seen ?? '') || now;
  const found: PixelCookies = {
    fbp: cookie('_fbp'),
    fbc: cookie('_fbc') ?? (fbclid ? `fb.1.${clickedAt}.${fbclid}` : undefined),
    ttp: cookie('_ttp'),
    ttclid: params.get('ttclid') || cookie('ttclid') || visit.ttclid,
    twclid: params.get('twclid') || storedTwclid(cookie('_twclid')) || visit.twclid,
  };
  return Object.fromEntries(Object.entries(found).filter(([, value]) => value));
}

/** Empty without advertising consent: the backend sends the platforms nothing for an attribution without `consent`. */
export function adAttribution(): Record<string, unknown> {
  return adConsent.granted ? { consent: true, ...pixelCookies() } : {};
}
