import type { Page, Route } from '@playwright/test';
import type { AiProviderStatus } from '../src/lib/api/admin';

const ACCOUNT = { id: 'a0', email: 'admin@example.com', name: 'Admin', locale: 'es', inserted_at: '2026-10-15T12:00:00Z' };
const SESSION = { access_token: 'access', refresh_token: 'refresh', expires_in: 900, account: ACCOUNT };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

export type Answer = { status?: number; body: unknown };
export type Call = { route: string; body: unknown };

/** An admin already signed in, on a site whose API answers with `state.status` until a handler says otherwise. */
export async function adminWorld(page: Page, status: AiProviderStatus, handlers: Record<string, (body: never) => Answer> = {}) {
  const state = { status, calls: [] as Call[], problems: [] as string[], outside: [] as string[] };
  page.on('pageerror', (e) => state.problems.push(e.message));
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (!url.pathname.startsWith('/api/v1/') && url.hostname !== '127.0.0.1' && url.protocol.startsWith('http')) state.outside.push(r.url());
  });
  await page.addInitScript(() => {
    localStorage.setItem('stabileo-admin-refresh-token', 'refresh');
    localStorage.setItem('stabileo-lang', 'es');
    localStorage.setItem('stabileo-lang-manual', '1');
  });
  const send = (route: Route, { status: code = 200, body }: Answer) =>
    route.fulfill({ status: code, contentType: 'application/json', headers: CORS, body: JSON.stringify(body) });
  await page.route('**/api/v1/**', (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const path = new URL(request.url()).pathname.replace(/^.*\/api\/v1\/admin/, '');
    if (path === '/auth/refresh') return send(route, { body: SESSION });
    if (path === '/auth/me') return send(route, { body: { account: ACCOUNT } });
    if (path.startsWith('/ai/provider')) {
      const name = `${request.method()} ${path.replace('/ai/provider', '') || '/'}`;
      const body = request.postDataJSON() as never;
      if (request.method() !== 'GET') state.calls.push({ route: name, body });
      return send(route, handlers[name]?.(body) ?? { body: { data: state.status } });
    }
    if (path.startsWith('/autoresearch')) return send(route, { body: { summary: { running_count: 0, queued_count: 0 } } });
    return send(route, { body: { data: [], meta: { total: 0, limit: 1, offset: 0 } } });
  });
  return state;
}

export const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
