import { BUILD_FEATURES } from './build-features';
import { test, expect, type Page } from '@playwright/test';
import { addTab, loadModel } from './fixtures';

type Finding = { ratio: number | 'dark box'; text: string; where: string };

/** Text under 3:1 against what is painted behind it, and, on the light ground, opaque dark boxes left over. */
function scan(page: Page, light: boolean): Promise<Finding[]> {
  return page.evaluate((light) => {
    const parse = (c: string): number[] | null => {
      const m = c.match(/[\d.]+/g);
      if (!m) return null;
      const v = m.map(Number);
      if (c.startsWith('color(')) for (let i = 0; i < 3; i++) v[i] *= 255;
      return [v[0], v[1], v[2], v[3] ?? 1];
    };
    const lum = ([r, g, b]: number[]) => {
      const f = (x: number) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const probe = document.body.appendChild(document.createElement('div'));
    probe.style.background = 'var(--st-bg)';
    const appGround = parse(getComputedStyle(probe).backgroundColor)!;
    probe.remove();
    const over = (top: number[], bot: number[]) => [0, 1, 2].map((i) => top[i] * top[3] + bot[i] * (1 - top[3])).concat(1);
    const ground = (el: Element) => {
      const stack: number[][] = [];
      for (let e: Element | null = el; e; e = e.parentElement) {
        const c = parse(getComputedStyle(e).backgroundColor);
        if (c && c[3] > 0) { stack.push(c); if (c[3] >= 0.99) break; }
      }
      let base = appGround;
      for (let i = stack.length - 1; i >= 0; i--) base = over(stack[i], base);
      return base;
    };
    const where = (el: Element) => {
      const parts: string[] = [];
      for (let e: Element | null = el; e && e !== document.body && parts.length < 4; e = e.parentElement) {
        parts.unshift((e as HTMLElement).dataset?.testid || String((e as HTMLElement).className || e.tagName).split(' ')[0]);
      }
      return parts.join(' > ');
    };
    const out: Finding[] = [];
    const seen = new Set<Element>();
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const text = n.textContent?.trim() ?? '';
      const el = n.parentElement;
      if (!el || seen.has(el) || !/[\p{L}\p{N}]/u.test(text)) continue;
      seen.add(el);
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.3 || parseFloat(cs.fontSize) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      if (el.closest('[disabled],[aria-disabled="true"],canvas,svg')) continue;
      const fg0 = parse(cs.color);
      if (!fg0) continue;
      const bg = ground(el);
      const fg = over(fg0, bg);
      const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      if (ratio < 3) out.push({ ratio: Math.round(ratio * 100) / 100, text: text.slice(0, 40), where: where(el) });
    }
    if (light) {
      for (const el of document.querySelectorAll('body *')) {
        if (el.closest('canvas,svg')) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 24 || r.height < 14 || r.bottom < 0 || r.top > innerHeight) continue;
        const cs = getComputedStyle(el);
        const c = parse(cs.backgroundColor);
        if (!c || c[3] < 0.9 || cs.position === 'fixed' && r.width >= innerWidth - 1) continue;
        if (el.closest('[aria-pressed="true"]') || el.querySelector(':scope > img')) continue;
        if (lum(c) < 0.06) out.push({ ratio: 'dark box', text: (el.textContent ?? '').trim().slice(0, 30), where: where(el) });
      }
    }
    return out;
  }, light);
}

async function open(page: Page, path: string, theme: 'dark' | 'light') {
  await page.addInitScript((t) => { try { localStorage.setItem('stabileo-theme', t); } catch { /* private */ } }, theme);
  await page.goto(`${path}?e2e=1`);
  await page.waitForFunction(() => !!window.__stabileo, null, { timeout: 45_000 });
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

const PUBLIC_PAGES = [
  '/en/', '/en/blog/', '/en/blog/bars-or-finite-elements/', '/en/changelog/', '/en/research/',
  '/en/research/benchmarks/cqc-1981/', '/en/tools/', '/en/tools/beam-frame/', '/en/tools/mohr-2d/',
  '/en/games/', '/en/games/diagram-game/', '/en/paper/', '/en/privacy/',
];

const MAX_SCREENS = 100;

/** The page scrolls inside `.landing` on most public routes; every screenful is read, top to bottom. */
async function scanPublic(page: Page, light: boolean): Promise<Finding[]> {
  const found = new Map<string, Finding>();
  const { step } = await page.evaluate(() => {
    const el = [...document.querySelectorAll<HTMLElement>('.landing, .paper-site')].find((e) => e.scrollHeight > e.clientHeight + 40) ?? document.scrollingElement as HTMLElement;
    (window as unknown as { __scroller: HTMLElement }).__scroller = el;
    return { step: Math.max(1, Math.floor(el.clientHeight * 0.9)) };
  });
  const end = () => page.evaluate(() => { const el = (window as unknown as { __scroller: HTMLElement }).__scroller; return Math.max(0, el.scrollHeight - el.clientHeight); });
  const scrollTop = () => page.evaluate(() => (window as unknown as { __scroller: HTMLElement }).__scroller.scrollTop);
  const read = async (y: number) => {
    await page.evaluate((y) => { (window as unknown as { __scroller: HTMLElement }).__scroller.scrollTo({ top: y, behavior: 'instant' }); }, y);
    await expect.poll(async () => Math.abs((await scrollTop()) - y), { message: `${page.url()} did not scroll to ${y}` }).toBeLessThanOrEqual(1);
    await page.waitForTimeout(250);
    for (const f of await scan(page, light)) found.set(`${f.where}|${f.text}`, f);
    return scrollTop();
  };
  let screens = 0;
  for (let y = 0; ; y = Math.min(y + step, await end())) {
    if (++screens > MAX_SCREENS) throw new Error(`${page.url()} is taller than ${MAX_SCREENS} screens; raise MAX_SCREENS rather than leave its bottom unread`);
    const at = await read(y);
    if (at >= (await end()) - 1) break;
  }
  return [...found.values()];
}

for (const theme of ['dark', 'light'] as const) {
  test.describe(`@smoke the public pages read in the ${theme} theme`, () => {
    test.use({ colorScheme: theme });
    for (const path of PUBLIC_PAGES) {
      test(path, async ({ page }) => {
        await page.goto(path);
        await expect(page.locator('#app .site-header')).toBeVisible();
        await page.waitForLoadState('networkidle');
        if (theme === 'light') await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
        else await expect(page.locator('html')).not.toHaveAttribute('data-theme');
        expect(await scanPublic(page, theme === 'light')).toEqual([]);
      });
    }
  });
}

for (const theme of ['dark', 'light'] as const) {
  test.describe(`@smoke every surface reads in the ${theme} theme`, () => {
    test('Basic: data, results, settings and the examples', async ({ page }) => {
      const found: Record<string, Finding[]> = {};
      await open(page, '/app/basic', theme);
      await loadModel(page, 'portal-frame');
      found.data = await scan(page, theme === 'light');
      await page.evaluate(() => window.__stabileoActions.solve());
      await page.getByTestId('rb-settings').click();
      found.settings = await scan(page, theme === 'light');
      await page.getByTestId('ws-space').click();
      await loadModel(page, '3d-portal-frame');
      await page.evaluate(() => window.__stabileoActions.solve());
      await page.getByTestId('rb-cmd-advanced').click();
      found.advanced = await scan(page, theme === 'light');
      await page.getByTestId('tb-file').click();
      await page.getByTestId('tb-open-example').click();
      await page.getByTestId('ex-group-pro').click();
      found.examples = await scan(page, theme === 'light');
      expect(Object.entries(found).filter(([, f]) => f.length)).toEqual([]);
    });

    test('dialogs and menus: help, AI, project, tutorials, history, the context menu, the mode hold and PRO to Basic', async ({ page }) => {
      const found: Record<string, Finding[]> = {};
      const closeAll = async () => { await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); };
      await open(page, '/app/basic', theme);
      await loadModel(page, 'portal-frame');
      await page.locator('.btn-help').click();
      found.help = await scan(page, theme === 'light');
      await closeAll();
      await page.getByTestId('ai-open').click();
      found.ai = await scan(page, theme === 'light');
      await closeAll();
      await page.getByTestId('tb-file').click();
      found.fileMenu = await scan(page, theme === 'light');
      await page.getByTestId('tb-tutorials').click();
      found.tutorials = await scan(page, theme === 'light');
      await closeAll();
      await page.getByTestId('tb-history').click();
      found.history = await scan(page, theme === 'light');
      await closeAll();
      await page.evaluate(() => window.__stabileoActions.openContextMenu(1));
      found.contextMenu = await scan(page, theme === 'light');
      await page.locator('.ctx-backdrop').click({ position: { x: 5, y: 5 } });
      await expect(page.locator('.ctx-menu')).toHaveCount(0);
      await page.getByTestId('ws-lock').click();
      await page.getByTestId('ws-space').click();
      found.modeHold = await scan(page, theme === 'light');
      await page.getByTestId('mode-lock-unlock').click();
      await expect(page.getByTestId('tab-switcher')).toHaveAttribute('data-mode', '3D');
      await page.getByTestId('ws-pro').click();
      await expect(page).toHaveURL(/\/app\/pro/);
      await addTab(page);
      await loadModel(page, 'mat-foundation');
      await page.getByTestId('tb-file').click();
      await page.getByTestId('tb-project-settings').click();
      found.project = await scan(page, theme === 'light');
      await closeAll();
      await page.getByTestId('ws-space').click();
      await expect(page.getByTestId('pro-to-basic')).toBeVisible();
      found.proToBasic = await scan(page, theme === 'light');
      await page.getByTestId('pro-to-basic-view').click();
      found.view = await scan(page, theme === 'light');
      expect(Object.entries(found).filter(([, f]) => f.length)).toEqual([]);
    });

    test('Professional: model panels, analysis and design', async ({ page }) => {
      const found: Record<string, Finding[]> = {};
      await open(page, '/app/pro', theme);
      await loadModel(page, BUILD_FEATURES.proPlatesUnified ? 'rc-qa-diagnostic-shells' : 'pro-edificio-7p');
      for (const panel of ['nodes', 'shells', 'specifications', 'loads']) {
        await page.getByTestId(`pr-cmd-${panel}`).click();
        found[panel] = await scan(page, theme === 'light');
      }
      await page.evaluate(() => window.__stabileoActions.solve());
      await page.getByTestId('pr-stage-analyse').click();
      await page.getByTestId('pr-cmd-diagnostics').click();
      found.diagnostics = await scan(page, theme === 'light');
      await page.getByTestId('pr-stage-design').click();
      found.design = await scan(page, theme === 'light');
      expect(Object.entries(found).filter(([, f]) => f.length)).toEqual([]);
    });
  });
}
