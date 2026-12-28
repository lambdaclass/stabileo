import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, type APIRequestContext, type Browser, type Page } from '@playwright/test';

export const API = `${process.env.FULLSTACK_API}/api/v1`;
export const WEB = process.env.FULLSTACK_WEB!;
const ADMIN = process.env.FULLSTACK_ADMIN!;
const PASSWORD = 'stabileo-demo-password';
export const CREDIT = 10_000;
export const people = JSON.parse(readFileSync(process.env.FULLSTACK_PEOPLE!, 'utf8')) as Record<string, { id: string; email: string; access: string; refresh: string; refresh2: string }>;

export async function call(request: APIRequestContext, who: string, method: 'get' | 'post', path: string, data?: unknown) {
  const res = await request[method](`${API}${path}`, { headers: { authorization: `Bearer ${people[who].access}` }, data });
  return { status: res.status(), body: await res.json().catch(() => null) };
}

let adminAccess = '';
export async function staff(request: APIRequestContext, method: 'get' | 'post' | 'put', path: string, data?: unknown) {
  if (!adminAccess) {
    const login = await request.post(`${API}/admin/auth/login`, { data: { email: 'admin@stabileo.com', password: PASSWORD } });
    expect(login.status()).toBe(200);
    adminAccess = (await login.json()).access_token;
  }
  const res = await request[method](`${API}/admin/billing${path}`, { headers: { authorization: `Bearer ${adminAccess}` }, data });
  return { status: res.status(), body: await res.json().catch(() => null) };
}

export const balance = async (request: APIRequestContext, who: string) =>
  (await call(request, who, 'get', '/billing/account')).body.data.credits.balance_micros / CREDIT;
export const priceOf = async (request: APIRequestContext, key: string) =>
  ((await (await request.get(`${API}/billing/catalog`)).json()).data.products as { key: string; price: { id: string } | null }[]).find((p) => p.key === key)!.price!.id;
export const rows = async (request: APIRequestContext, kind: string, who: string) =>
  ((await staff(request, 'get', `/${kind}?mode=test&search=${encodeURIComponent(people[who].email)}`)).body.data as Record<string, any>[]).filter((r) => r.account_id === people[who].id);

const script = (name: string, ...args: string[]) =>
  execFileSync('mix', ['run', `../scripts/billing-sandbox/fullstack/${name}.exs`, ...args], {
    cwd: fileURLToPath(new URL('../../backend', import.meta.url)), stdio: 'pipe', encoding: 'utf8',
  });

export const spend = (who: string, credits: number) => void script('spend', people[who].email, String(credits));

export interface Facts {
  account: boolean;
  balance: number | null;
  ledger: { kind: string; micros: number; source: string | null }[];
  holds: { status: string; reserved: number; consumed: number }[];
  orders: number;
  subscriptions: number;
  customers: number;
  projects: number;
  sessions: number;
  closing: number;
  provider: string[];
  payments: { total: number; status: string; owned: boolean }[];
}

/** What the database holds about a person, whatever the screens say. */
export const facts = (who: string): Facts => JSON.parse(script('facts', people[who].id).match(/^FACTS (.*)$/m)![1]);

/** Moves the end of what a person has (`holds` or `period`) to a second ago, as time would. */
export const runOut = (who: string, what: 'holds' | 'period') => void script('run_out', people[who].id, what);

/** Kills the backend without a goodbye and starts it again. */
export const crashBackend = () => void execFileSync('bash', [process.env.FULLSTACK_RESTART!], { stdio: 'pipe', timeout: 120_000 });

export async function buyByApi(request: APIRequestContext, who: string, key: string, extra: Record<string, unknown> = {}) {
  const opened = await call(request, who, 'post', '/billing/checkout', { price_id: await priceOf(request, key) });
  expect(opened.status, JSON.stringify(opened.body)).toBeLessThan(300);
  return call(request, who, 'post', `/billing/simulator/orders/${opened.body.data.order.id}/pay`, { card: '4242 4242 4242 4242', country: 'US', ...extra });
}

export async function appAs(browser: Browser, who: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript((refresh) => {
    if (sessionStorage.getItem('fs')) return;
    sessionStorage.setItem('fs', '1');
    localStorage.setItem('stabileo-lang', 'es');
    localStorage.setItem('stabileo-lang-manual', '1');
    localStorage.setItem('stabileo-refresh-token', refresh);
  }, people[who].refresh);
  await page.goto(`${WEB}/app/basic?e2e=1&billing=plans`);
  await expect(page.getByTestId('billing-dialog')).toBeVisible({ timeout: 90_000 });
  return page;
}

export async function adminPage(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto(`${ADMIN}/billing`);
  await page.getByTestId('admin-login-email').fill('admin@stabileo.com', { timeout: 60_000 });
  await page.getByTestId('admin-login-password').fill(PASSWORD);
  await page.getByTestId('admin-login-submit').click();
  await expect(page.getByTestId('admin-login')).toBeHidden();
  await page.goto(`${ADMIN}/billing`);
  await expect(page.getByTestId('admin-billing-tab-payments')).toBeVisible({ timeout: 60_000 });
  return page;
}
