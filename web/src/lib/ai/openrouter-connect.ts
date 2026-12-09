export const OPENROUTER_CHANNEL = 'stabileo-openrouter';
export const OPENROUTER_STORAGE_KEY = 'stabileo-openrouter-result';
const AUTH_URL = 'https://openrouter.ai/auth';
const EXCHANGE_URL = 'https://openrouter.ai/api/v1/auth/keys';

export class OpenRouterConnectError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.name = 'OpenRouterConnectError';
    this.code = code;
  }
}

export interface PendingConnect {
  key: Promise<string>;
  cancel(): void;
}

function base64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function challengeOf(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

type Answer = { code: string } | { error: string };

function parse(data: unknown, state: string): Answer | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (d.type !== OPENROUTER_CHANNEL || d.state !== state) return null;
  if (typeof d.code === 'string' && d.code) return { code: d.code };
  return { error: typeof d.error === 'string' && d.error ? d.error : 'denied' };
}

async function exchange(code: string, verifier: string, fetcher: typeof fetch): Promise<string> {
  let resp: Response;
  try {
    resp = await fetcher(EXCHANGE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
    });
  } catch {
    throw new OpenRouterConnectError('network');
  }
  if (!resp.ok) throw new OpenRouterConnectError('exchange_failed');
  const body = (await resp.json().catch(() => null)) as { key?: unknown } | null;
  if (!body || typeof body.key !== 'string' || !body.key) throw new OpenRouterConnectError('exchange_failed');
  return body.key;
}

/**
 * Opens OpenRouter's approval page; call it straight from the click, or the browser blocks it.
 * Only the answer carrying this attempt's `state` is taken, and the code trades only with this
 * attempt's verifier, which never leaves this page.
 */
export function connectOpenRouter(win: Window = window, fetcher: typeof fetch = fetch): PendingConnect {
  const popup = win.open('', 'stabileo-openrouter', 'popup,width=520,height=720');
  if (!popup) return { key: Promise.reject(new OpenRouterConnectError('popup_blocked')), cancel: () => {} };

  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const state = base64url(crypto.getRandomValues(new Uint8Array(16)));
  let settled = false;
  let finish: (answer: Answer) => void = () => {};
  const key = new Promise<string>((resolve, reject) => {
    finish = (a) => {
      if ('code' in a) exchange(a.code, verifier, fetcher).then(resolve, reject);
      else reject(new OpenRouterConnectError(a.error));
    };
  });

  let channel: BroadcastChannel | null = null;
  const done = (a: Answer | null) => {
    if (!a || settled) return;
    settled = true;
    win.removeEventListener('message', onMessage);
    win.removeEventListener('storage', onStorage);
    channel?.close();
    finish(a);
  };
  const onMessage = (e: MessageEvent) => {
    if (e.origin === win.location.origin) done(parse(e.data, state));
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key !== OPENROUTER_STORAGE_KEY || !e.newValue) return;
    try {
      done(parse(JSON.parse(e.newValue), state));
    } catch {
      return;
    }
  };

  win.addEventListener('message', onMessage);
  win.addEventListener('storage', onStorage);
  try {
    channel = new BroadcastChannel(OPENROUTER_CHANNEL);
    channel.onmessage = (e) => done(parse(e.data, state));
  } catch {
    channel = null;
  }

  void challengeOf(verifier).then(
    (challenge) => {
      if (settled) return;
      const q = new URLSearchParams({
        callback_url: `${win.location.origin}/openrouter-callback.html`,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state,
        key_label: 'Stabileo',
      });
      popup.location.href = `${AUTH_URL}?${q}`;
    },
    () => done({ error: 'failed' }),
  );

  return {
    key,
    cancel() {
      try {
        popup.close();
      } catch {
        return;
      } finally {
        done({ error: 'cancelled' });
      }
    },
  };
}

export async function openRouterKeyUrl(key: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `https://openrouter.ai/keys/${hex}`;
}
