import { INSTALL_ID_AT_KEY, INSTALL_ID_KEY, resetUsage } from '../telemetry/usage';
import { usageConsent } from '../telemetry/consent.svelte';
import { OAUTH_STORAGE_KEY } from '../auth/google-popup';

export const ACCOUNT_CHANNEL = 'stabileo-account';
export const REFRESH_TOKEN_KEY = 'stabileo-refresh-token';

/**
 * What Stabileo keeps in this browser about an account, and nothing else: the session token, the
 * pending sign-in answer and the usage id. The autosave, models never saved to the cloud,
 * third-party AI keys and every refusal of an optional use stay.
 */
export const ACCOUNT_KEYS = [REFRESH_TOKEN_KEY, OAUTH_STORAGE_KEY, INSTALL_ID_KEY, INSTALL_ID_AT_KEY] as const;

export function forgetAccountStorage(storage: Pick<Storage, 'removeItem'> | null = safeStorage()): void {
  resetUsage();
  usageConsent.forget();
  if (!storage) return;
  for (const key of ACCOUNT_KEYS) {
    try {
      storage.removeItem(key);
    } catch {
      /* private mode: nothing was kept */
    }
  }
}

export type AccountMessage = { type: 'erased'; account: string };

export function announceErasure(account: string): void {
  try {
    const channel = new BroadcastChannel(ACCOUNT_CHANNEL);
    channel.postMessage({ type: 'erased', account } satisfies AccountMessage);
    channel.close();
  } catch {
    /* no BroadcastChannel: other tabs find their session refused on the next refresh */
  }
}

export function onErasureElsewhere(listener: (account: string) => void): () => void {
  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel(ACCOUNT_CHANNEL);
    channel.onmessage = (e: MessageEvent) => {
      const m = e.data as Partial<AccountMessage> | null;
      if (m?.type === 'erased' && typeof m.account === 'string') listener(m.account);
    };
  } catch {
    return () => {};
  }
  return () => channel?.close();
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
