import { ApiError } from '../lib/api/client';
import { adminAuth } from './admin-auth.svelte';
import { adminRoute, OAUTH_CALLBACK_PATH, PAGE_PATHS, pageFromPath } from './admin-route.svelte';
import { adminErrorText, oauthErrorText } from './error-text';
import { t } from '../lib/i18n';

const RETURN_KEY = 'stabileo-admin-return';

/** Where to land once Google sends the person back. */
export function rememberReturnPath(): void {
  try {
    sessionStorage.setItem(RETURN_KEY, adminRoute.path);
  } catch {
    return;
  }
}

function takeReturnPath(): string {
  try {
    const path = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
    return PAGE_PATHS[pageFromPath(path ?? '/')];
  } catch {
    return PAGE_PATHS.overview;
  }
}

export type OAuthOutcome = { ok: true } | { ok: false; message: string };

export async function completeOAuthCallback(search: string): Promise<OAuthOutcome> {
  const qs = new URLSearchParams(search);
  const oauthError = qs.get('oauth_error');
  if (oauthError) return { ok: false, message: oauthErrorText(oauthError) };

  const code = qs.get('code');
  if (!code) return { ok: false, message: t('admin.oauth.err.missing_code') };

  try {
    await adminAuth.exchangeOAuthCode(code);
  } catch (e) {
    adminRoute.replace(OAUTH_CALLBACK_PATH);
    const message = e instanceof ApiError && e.status === 401
      ? t('admin.err.invalid_or_expired_code')
      : adminErrorText(e);
    return { ok: false, message };
  }
  adminRoute.replace(takeReturnPath());
  return { ok: true };
}
