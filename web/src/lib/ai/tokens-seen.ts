export const SEEN_KEY = 'stabileo.ai.tokens-seen';

export function seenGrants(): Record<string, string> {
  try {
    const stored: unknown = JSON.parse(globalThis.localStorage?.getItem(SEEN_KEY) ?? '{}');
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? (stored as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function rememberSeenGrant(accountId: string, grantId: string): void {
  try {
    globalThis.localStorage?.setItem(SEEN_KEY, JSON.stringify({ ...seenGrants(), [accountId]: grantId }));
  } catch {
    return;
  }
}

export function forgetSeenGrants(accountId: string): void {
  const { [accountId]: _erased, ...others } = seenGrants();
  try {
    if (Object.keys(others).length > 0) globalThis.localStorage?.setItem(SEEN_KEY, JSON.stringify(others));
    else globalThis.localStorage?.removeItem(SEEN_KEY);
  } catch {
    return;
  }
}
