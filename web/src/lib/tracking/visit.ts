const COOKIE = 'stb_visit';
const PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'network', 'gclid', 'gbraid', 'wbraid', 'fbclid', 'ttclid', 'twclid'] as const;
const MAX_AGE = 30 * 24 * 60 * 60;
const MAX_LENGTH = 200;
const CLICK_ID_MAX_LENGTH = 1000;
const WHOLE = new Set<string>(['fbclid', 'ttclid', 'twclid']);

export type Visit = Partial<Record<(typeof PARAMS)[number] | 'referrer' | 'landing' | 'first_seen', string>>;

const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, '');

/** An exam room's path is its access code: never kept as a landing or a sign-up page. */
export function privatePath(pathname: string): boolean {
  return /^\/app\/exam(\/|$)/.test(pathname);
}

export function externalHost(referrer: string, ownHost: string): string | undefined {
  try {
    const host = bareHost(new URL(referrer).hostname);
    const own = bareHost(ownHost);
    if (!host || host === own || host.endsWith(`.${own}`) || own.endsWith(`.${host}`)) return undefined;
    return host;
  } catch {
    return undefined;
  }
}

export function visitFrom(search: string, referrer: string, loc: { hostname: string; pathname: string }, now = new Date()): Visit {
  const params = new URLSearchParams(search);
  const visit: Visit = {};
  for (const key of PARAMS) {
    // An ad's own link may carry hand-written tags; the platform appends its URL parameters after them, and those name the real campaign, ad set and ad.
    const value = params.getAll(key).map((v) => v.trim()).filter(Boolean).at(-1);
    if (!value) continue;
    if (!WHOLE.has(key)) visit[key] = value.slice(0, MAX_LENGTH);
    else if (value.length <= CLICK_ID_MAX_LENGTH) visit[key] = value;
  }
  const host = externalHost(referrer, loc.hostname);
  if (host) visit.referrer = host;
  if (Object.keys(visit).length === 0) return visit;
  if (!privatePath(loc.pathname)) visit.landing = loc.pathname.slice(0, MAX_LENGTH);
  visit.first_seen = now.toISOString();
  return visit;
}

export function readVisit(doc: Pick<Document, 'cookie'> = document): Visit {
  const raw = doc.cookie.split('; ').find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(raw));
    if (typeof parsed !== 'object' || parsed === null) return {};
    const visit: Visit = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string' && value) (visit as Record<string, string>)[key] = WHOLE.has(key) ? value : value.slice(0, MAX_LENGTH);
    }
    return visit;
  } catch {
    return {};
  }
}

let arrival: Visit = {};

/** Kept in memory only: without advertising consent nothing about the visit is stored on the device. */
export function noteArrival(win: Pick<Window, 'location'> & { document: Pick<Document, 'referrer'> } = window): Visit {
  arrival = visitFrom(win.location.search, win.document.referrer, win.location);
  return arrival;
}

/** Only with advertising consent. A direct arrival leaves the stored visit alone. */
export function captureVisit(win: Pick<Window, 'location'> & { document: Pick<Document, 'cookie' | 'referrer'> } = window): Visit {
  const current = visitFrom(win.location.search, win.document.referrer, win.location);
  const visit = Object.keys(current).length > 0 ? current : arrival;
  if (Object.keys(visit).length === 0) return readVisit(win.document);
  const secure = win.location.protocol === 'https:' ? '; Secure' : '';
  try {
    win.document.cookie = `${COOKIE}=${encodeURIComponent(JSON.stringify(visit))}; path=/; max-age=${MAX_AGE}; SameSite=Lax${secure}`;
  } catch {
    /* cookies blocked: the visit is not kept */
  }
  return visit;
}

/** Without advertising consent only what in the app asked for the account goes: no campaign, click id, referrer or page. */
export function signupSource(trigger: string, consented: boolean, doc: Pick<Document, 'cookie'> = document, path = location.pathname): Record<string, string> {
  if (!consented) return { trigger: trigger.slice(0, 64) };
  const visit = readVisit(doc);
  if (visit.landing && privatePath(visit.landing)) delete visit.landing;
  return privatePath(path)
    ? { ...visit, trigger: trigger.slice(0, 64) }
    : { ...visit, trigger: trigger.slice(0, 64), page: path.slice(0, 256) };
}

/** A refusal drops what the arrival's address said, so a later consent on the same page cannot pick it up either. */
export function forgetArrival(): void {
  arrival = {};
}

const AD_COOKIE = /^(stb_visit|_fbp|_fbc|_ga\w*|_gid|_gcl_\w+|_ttp|tto?clid|ttcsid\w*|_tt_enable_cookie|_twclid|_twpid|_twsid)$/;

export function clearAdCookies(doc: Pick<Document, 'cookie'> = document, host = location.hostname, secure = location.protocol === 'https:'): void {
  const domains = ['', `; domain=${host}`, `; domain=.${host.replace(/^www\./, '')}`];
  const flags = secure ? ['', '; Secure', '; SameSite=Lax; Secure', '; SameSite=None; Secure'] : [''];
  for (const name of doc.cookie.split('; ').map((c) => c.split('=')[0])) {
    if (!AD_COOKIE.test(name)) continue;
    for (const domain of domains) for (const flag of flags) doc.cookie = `${name}=; path=/; max-age=0${domain}${flag}`;
  }
}
