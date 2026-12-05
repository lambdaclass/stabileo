import { BUILD_FEATURES, TOOLS_SKIP_REASON } from './build-features';
import { BUILD_PUBLIC_LOCALES } from './build-locales';
import { test, expect, type Page } from '@playwright/test';
import { TOOLS } from '../src/components/tools/registry';

test.skip(!BUILD_FEATURES.tools, TOOLS_SKIP_REASON);

const MODEL_IDS = TOOLS.filter(tool => tool.kind === 'model').map(tool => tool.id);


const value = async (page: Page, testId: string) => Number(await page.getByTestId(testId).getAttribute('data-value'));
const slide = (page: Page, key: string, to: number) => page.getByTestId(`param-${key}`).evaluate((el: HTMLInputElement, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, to);
const near = (actual: number, expected: number, relative: number) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(relative * Math.abs(expected));
const receivesPointer = (el: Element) => {
  const b = el.getBoundingClientRect();
  const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
  return !!hit && (hit === el || el.contains(hit) || (el as HTMLInputElement).labels?.[0]?.contains(hit) === true);
};
const pageOverflow = (page: Page) => page.evaluate(() => [...document.querySelectorAll('main *')].filter(el => {
  for (let parent = el.parentElement; parent && parent.tagName !== 'MAIN'; parent = parent.parentElement) if (getComputedStyle(parent).overflowX !== 'visible') return false;
  const box = el.getBoundingClientRect();
  return box.width > 0 && (box.right > innerWidth + 1 || box.left < -1);
}).map(el => `${el.tagName.toLowerCase()}.${el.className}`));

test('@smoke model tools: a slider re-solves, and the share link and editor carry the model', async ({ page, request }) => {
  const html = await (await request.get('/en/tools/')).text();
  expect(html).toContain('id="prerender"');
  for (const id of MODEL_IDS) expect(html).toContain(`/en/tools/${id}/`);
  expect(html).not.toContain('/en/examples/');
  await page.goto('/en/?e2e=1');
  await page.locator('.hero').getByRole('link', { name: /Tools/ }).click();
  await expect(page).toHaveURL(/\/en\/tools\/?/);
  await expect(page.getByTestId('card-beam-frame')).toBeVisible();
  await page.getByTestId('card-beam-frame').getByRole('heading').getByRole('link').click();
  await expect(page).toHaveURL(/\/en\/tools\/beam-frame\/?(\?|$)/);
  await expect(page.getByTestId('readout-maxMoment')).toBeVisible();
  near(await value(page, 'readout-maxMoment'), 45, 1e-9);
  near(await value(page, 'peak-moment'), 45, 1e-9);
  await expect(page.getByTestId('certificate')).toHaveAttribute('data-status', 'certified');

  await page.getByTestId('param-span').fill('8');
  await expect(page.getByTestId('value-span')).toHaveText('8');
  await expect.poll(() => value(page, 'readout-maxMoment')).toBeCloseTo(80, 6);
  await expect.poll(() => value(page, 'peak-moment')).toBeCloseTo(80, 6);
  near(await value(page, 'reference-maxMoment'), 80, 1e-12);
  const share = await page.getByTestId('share-link').getAttribute('href');
  expect(share).toMatch(/\/en\/tools\/beam-frame\/?\?span=8$/);
  expect(new URL(page.url()).searchParams.get('span')).toBe('8');

  const shared = new URL(share!);
  await page.goto(`${shared.pathname}${shared.search}&e2e=1`);
  await expect(page.getByTestId('value-span')).toHaveText('8');
  await expect.poll(() => value(page, 'readout-maxMoment')).toBeCloseTo(80, 6);

  await page.getByTestId('open-editor').click();
  await expect(page).toHaveURL(/\/app\/basic\?e2e=1#data=2\./);
  await expect.poll(() => page.evaluate(() => (window as any).__stabileo?.memberAxialForces()?.length ?? 0), { timeout: 60000 }).toBe(2); // slow-ok: The editor initializes WASM and solves the shared example model before publishing member forces.
  const nodes: [number, { x: number }][] = await page.evaluate(() => (window as any).__stabileo.entityData('setting', 'nodes'));
  expect(nodes.map(([, n]) => n.x).sort((a, b) => a - b)).toEqual([0, 4, 8]);
});

for (const id of ['beam-frame', 'outrigger', 'tower']) test(`@smoke an old /examples/${id}/ address with its settings lands on the tool, settings kept`, async ({ page }) => {
  const query = id === 'beam-frame' ? '?span=8' : id === 'outrigger' ? '?position=0.9' : '?topMass=100';
  await page.goto(`/en/examples/${id}/${query}&e2e=1`);
  await expect(page).toHaveURL(new RegExp(`/en/tools/${id}/\\?`));
  const [key, expected] = query.slice(1).split('=');
  expect(new URL(page.url()).searchParams.get(key)).toBe(expected);
  expect(new URL(page.url()).searchParams.get('e2e')).toBe('1');
  await expect(page.getByTestId(`value-${key}`)).toHaveText(expected);
  await expect(page.getByTestId('certificate')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://stabileo.com/en/tools/${id}/`);
});

test('@smoke a model tool marks its numbers as previous while a new solve is pending, then shows the new ones', async ({ page }) => {
  await page.goto('/en/tools/beam-frame/?e2e=1');
  await expect(page.getByTestId('readout-maxMoment')).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId('tool-results')).toHaveAttribute('aria-busy', 'false');
  const pending = await page.getByTestId('param-span').evaluate(async (el: HTMLInputElement) => {
    el.value = '8';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 40));
    const results = document.querySelector('[data-testid=tool-results]')!;
    return { busy: results.getAttribute('aria-busy'), stale: results.classList.contains('stale'), shown: document.querySelectorAll('[data-testid^=readout-]').length, figures: document.querySelector('[data-testid=figures]')!.getAttribute('aria-busy') };
  });
  expect(pending).toEqual({ busy: 'true', stale: true, shown: 3, figures: 'true' });
  await expect.poll(() => value(page, 'readout-maxMoment')).toBeCloseTo(80, 6);
  await expect(page.getByTestId('tool-results')).toHaveAttribute('aria-busy', 'false');
  await expect(page.getByTestId('tool-results')).not.toHaveClass(/\bstale\b/);
});

type Dimming = { t: number; stale: boolean; readouts: string; figures: string[] };
type Release = { at: number; readouts: string; figures: string[]; transitions: { delay: number; elapsed: number | null; start: number }[]; deadline: number };
type Watched = { samples: Dimming[]; dimming: { targets: number; started: number; first: number; last: number } };
type FastWatched = { samples: Dimming[]; release: Release };
type HeldSolves = { hold: boolean; replayed: number; held: number; release: () => void; arrived: () => Promise<void>; read: (start: number) => Dimming };

const holdModelSolves = (page: Page) => page.addInitScript(() => {
  const Real = window.Worker;
  const answers = new Map<string, unknown>();
  const held: (() => void)[] = [];
  const arrivals: (() => void)[] = [];
  const gate: HeldSolves = {
    hold: false,
    replayed: 0,
    get held() { return held.length; },
    release() { gate.hold = false; for (const deliver of held.splice(0)) deliver(); },
    arrived: () => held.length > 0 ? Promise.resolve() : new Promise<void>(resolve => arrivals.push(resolve)),
    read: start => {
      const results = document.querySelector('[data-testid=tool-results]')!;
      return {
        t: performance.now() - start,
        stale: results.classList.contains('stale'),
        readouts: getComputedStyle(results.querySelector(':scope > div[aria-live]')!).opacity,
        figures: [...new Set([...document.querySelectorAll('[data-testid=figures] .tool-figure')].map(figure => getComputedStyle(figure).opacity))],
      };
    },
  };
  (window as unknown as { __solves: HeldSolves }).__solves = gate;
  class HeldWorker {
    onmessage: ((event: MessageEvent) => void) | null = null;
    onerror: ((event: ErrorEvent) => void) | null = null;
    private worker: Worker;
    private requests = new Map<number, string>();
    constructor(url: string | URL, options?: WorkerOptions) {
      this.worker = new Real(url, options);
      this.worker.onerror = event => this.onerror?.(event);
      this.worker.onmessage = event => {
        const key = this.requests.get(event.data?.token);
        if (key !== undefined) answers.set(key, event.data.outcome);
        this.deliver(event);
      };
    }
    private deliver(event: MessageEvent) {
      if (!gate.hold) { this.onmessage?.(event); return; }
      held.push(() => this.onmessage?.(event));
      for (const arrived of arrivals.splice(0)) arrived();
    }
    postMessage(message: { id: string; values: unknown; token: number }) {
      const key = JSON.stringify({ id: message.id, values: message.values });
      if (answers.has(key)) {
        gate.replayed++;
        setTimeout(() => this.deliver(new MessageEvent('message', { data: { token: message.token, outcome: answers.get(key) } })));
        return;
      }
      this.requests.set(message.token, key);
      this.worker.postMessage(message);
    }
    terminate() { this.worker.terminate(); }
  }
  window.Worker = new Proxy(Real, {
    construct: (target, [url, options]) => String(url).includes('run.worker') ? new HeldWorker(url, options) : new target(url, options),
  });
});

const slideAndWatch = (page: Page, to: number, duration: number) => page.getByTestId('param-span').evaluate(async (el: HTMLInputElement, { to, duration }): Promise<Watched> => {
  const gate = (window as unknown as { __solves: HeldSolves }).__solves;
  const results = document.querySelector('[data-testid=tool-results]')!;
  const targets = () => [results.querySelector(':scope > div[aria-live]')!, ...document.querySelectorAll('[data-testid=figures] .tool-figure')];
  const opacityTransition = (target: Element) => target.getAnimations().find((a): a is CSSTransition => a instanceof CSSTransition && a.transitionProperty === 'opacity');
  const start = performance.now();
  el.value = String(to);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  const samples: Dimming[] = [];
  const started = new Map<Element, number>();
  const dimmedFor = () => started.size === targets().length && performance.now() - start > Math.max(...started.values()) + 450;
  while (performance.now() - start < duration || (!dimmedFor() && performance.now() - start < duration + 5000)) {
    await new Promise(resolve => requestAnimationFrame(resolve));
    samples.push(gate.read(start));
    for (const target of targets()) {
      const transition = opacityTransition(target);
      if (transition && transition.startTime !== null && !started.has(target)) started.set(target, Number(transition.startTime) - start);
    }
  }
  const times = [...started.values()];
  return { samples, dimming: { targets: targets().length, started: started.size, first: Math.min(...times), last: Math.max(...times) } };
}, { to, duration });

const slideReleaseAndWatch = (page: Page, to: number, delay: number, framesAfterRelease: number, margin: number) => page.getByTestId('param-span').evaluate(async (el: HTMLInputElement, { to, delay, framesAfterRelease, margin }): Promise<FastWatched> => {
  const gate = (window as unknown as { __solves: HeldSolves }).__solves;
  const results = document.querySelector('[data-testid=tool-results]')!;
  const targets = () => [results.querySelector(':scope > div[aria-live]')!, ...document.querySelectorAll('[data-testid=figures] .tool-figure')];
  const opacityTransition = (target: Element) => target.getAnimations().find((a): a is CSSTransition => a instanceof CSSTransition && a.transitionProperty === 'opacity');
  const start = performance.now();
  el.value = String(to);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  let release: Release | null = null;
  const released = (async () => {
    await gate.arrived();
    if (!results.classList.contains('stale')) await new Promise<void>(resolve => {
      const observer = new MutationObserver(() => {
        if (results.classList.contains('stale')) { observer.disconnect(); resolve(); }
      });
      observer.observe(results, { attributes: true, attributeFilter: ['class'] });
    });
    const at = performance.now() - start;
    const { readouts, figures } = gate.read(start);
    const transitions = targets().map(target => {
      const transition = opacityTransition(target);
      if (!transition) return { delay: NaN, elapsed: NaN, start: at };
      return {
        delay: Number(transition.effect!.getTiming().delay),
        elapsed: transition.currentTime === null ? null : Number(transition.currentTime),
        start: transition.startTime === null ? at : Number(transition.startTime) - start,
      };
    });
    release = { at, readouts, figures, transitions, deadline: Math.max(at, ...transitions.map(transition => transition.start)) + delay };
    gate.release();
  })();
  const samples: Dimming[] = [];
  const done = (sample: Dimming) => {
    if (!release) return false;
    const after = samples.filter(s => s.t > release!.at);
    return after.length >= framesAfterRelease && sample.t >= release.deadline + margin;
  };
  let sample: Dimming;
  do {
    await new Promise(resolve => requestAnimationFrame(resolve));
    sample = gate.read(start);
    samples.push(sample);
  } while (!done(sample));
  await released;
  return { samples, release: release! };
}, { to, delay, framesAfterRelease, margin });

test('@smoke under reduced motion a model tool dims pending numbers only after its delay, so a fast solve does not flash', async ({ page }) => {
  await holdModelSolves(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/en/tools/beam-frame/?e2e=1');
  await expect(page.getByTestId('readout-maxMoment')).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId('tool-results')).toHaveAttribute('aria-busy', 'false');
  const initial = Number(await page.getByTestId('param-span').inputValue());
  const before = await value(page, 'readout-maxMoment');
  expect(initial).not.toBe(8);

  await page.evaluate(() => { (window as unknown as { __solves: HeldSolves }).__solves.hold = true; });
  const { samples: pending, dimming } = await slideAndWatch(page, 8, 700);
  expect(pending.every(sample => sample.stale)).toBe(true);
  expect(dimming.started).toBe(dimming.targets);
  const early = pending.filter(sample => sample.t < dimming.first + 280);
  expect(early.length).toBeGreaterThan(0);
  expect(early.map(sample => [sample.readouts, sample.figures])).toEqual(early.map(() => ['1', ['1']]));
  expect(await page.evaluate(() => {
    const results = document.querySelector('[data-testid=tool-results]')!;
    const delayedOpacity = (target: Element) => {
      const style = getComputedStyle(target);
      const list = (value: string) => value.split(',').map(entry => entry.trim());
      const properties = list(style.transitionProperty);
      const durations = list(style.transitionDuration);
      const delays = list(style.transitionDelay);
      return properties
        .map((property, i) => ({ property, duration: durations[i % durations.length], delay: delays[i % delays.length] }))
        .filter(({ property, delay }) => (property === 'opacity' || property === 'all') && parseFloat(delay) > 0)
        .map(({ duration, delay }) => [delay, duration]);
    };
    return {
      stale: results.classList.contains('stale'),
      readouts: delayedOpacity(results.querySelector(':scope > div[aria-live]')!),
      figures: [...new Set([...document.querySelectorAll('[data-testid=figures] .tool-figure')].map(figure => JSON.stringify(delayedOpacity(figure))))].map(entry => JSON.parse(entry)),
    };
  })).toEqual({ stale: true, readouts: [['0.3s', '0s']], figures: [[['0.3s', '0s']]] });
  const late = pending.filter(sample => sample.t > dimming.last + 350);
  expect(late.length).toBeGreaterThan(0);
  expect(late.map(sample => [sample.readouts, sample.figures])).toEqual(late.map(() => ['0.55', ['0.55']]));
  expect(await value(page, 'readout-maxMoment')).toBe(before);
  const released = await page.evaluate(async () => {
    const gate = (window as unknown as { __solves: HeldSolves }).__solves;
    await gate.arrived();
    const held = gate.held;
    gate.release();
    await new Promise(resolve => requestAnimationFrame(resolve));
    const { stale, readouts, figures } = gate.read(0);
    return { held, stale, readouts, figures };
  });
  expect(released).toEqual({ held: 1, stale: false, readouts: '1', figures: ['1'] });
  expect(await value(page, 'readout-maxMoment')).toBeCloseTo(80, 6);

  await page.evaluate(() => { (window as unknown as { __solves: HeldSolves }).__solves.hold = true; });
  const { samples: fast, release } = await slideReleaseAndWatch(page, initial, 300, 3, 100);
  expect([release.readouts, release.figures]).toEqual(['1', ['1']]);
  expect(release.transitions.length).toBe(dimming.targets);
  for (const { delay, elapsed } of release.transitions) {
    expect(delay).toBe(300);
    if (elapsed !== null) expect(elapsed).toBeLessThan(delay);
  }
  const afterRelease = fast.filter(sample => sample.t > release.at);
  expect(afterRelease.length).toBeGreaterThanOrEqual(3);
  const pastDeadline = fast.filter(sample => sample.t >= release.deadline);
  expect(pastDeadline.length).toBeGreaterThan(0);
  expect(pastDeadline.every(sample => !sample.stale)).toBe(true);
  expect(fast.map(sample => [sample.readouts, sample.figures])).toEqual(fast.map(() => ['1', ['1']]));
  expect(await value(page, 'readout-maxMoment')).toBe(before);
  expect(await page.evaluate(() => (window as unknown as { __solves: HeldSolves }).__solves.replayed)).toBe(1);
});

test('@smoke model tools solve a point load on a support with the zero closed-form solution', async ({ page }) => {
  await page.goto('/en/tools/beam-frame/?load=0&point=50&position=0&e2e=1');
  await expect(page.getByTestId('refusal')).toHaveCount(0);
  await expect(page.getByTestId('readout-maxMoment')).toBeVisible();
  expect(await value(page, 'readout-maxMoment')).toBe(0);
  expect(await value(page, 'reference-maxMoment')).toBe(0);
  expect(await value(page, 'readout-maxDeflection')).toBe(0);
  await expect(page.getByTestId('certificate')).toHaveAttribute('data-status', 'certified');
});

test('@smoke model tools report the engine refusing a model with no load', async ({ page }) => {
  await page.goto('/en/tools/beam-frame/?load=0&e2e=1');
  await expect(page.getByTestId('refusal')).toBeVisible();
  await expect(page.getByTestId('readout-maxMoment')).toHaveCount(0);
});

test('@smoke a model the engine refuses says why in place of its drawings', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/en/tools/rc-column/?barDia=12&e2e=1');
  await expect(page.getByTestId('figure-section').locator('svg')).toBeVisible({ timeout: 30000 });
  await page.getByTestId('param-b').fill('0.45');
  const reason = page.getByTestId('viewer-refusal');
  await expect(reason).toHaveAttribute('data-code', 'needsCrossties');
  await expect(reason).toContainText('needs a crosstie');
  await expect(page.getByTestId('figures')).toHaveCount(0);
  await expect(page.getByTestId('refusal')).toHaveAttribute('data-code', 'needsCrossties');
  await page.getByTestId('param-b').fill('0.4');
  await expect(page.getByTestId('figure-section').locator('svg')).toBeVisible();
  await expect(reason).toHaveCount(0);
});

test('@smoke rc-column solves at its widest section with the default three bars per face', async ({ page }) => {
  await page.goto('/en/tools/rc-column/?e2e=1');
  await expect(page.getByTestId('certificate')).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId('param-b')).toHaveAttribute('max', '0.45');
  await slide(page, 'b', 0.8);
  await expect(page.getByTestId('value-b')).toHaveText('0.45');
  await expect(page.getByTestId('certificate')).toBeVisible();
  await expect(page.getByTestId('refusal')).toHaveCount(0);
  await expect(page.getByTestId('figure-section').locator('svg')).toBeVisible();
});

const LEGENDS: [string, string, string, string, RegExp][] = [
  ['outrigger', '', 'outrigger', 'deformed', /^deformed ×[\d,.]+$/],
  ['earthquake-frame', '', 'deformed', 'deformed', /^deformed ×[\d,.]+$/],
  ['beam-frame', '?system=1', 'deflection', 'deformed', /^deformed ×[\d,.]+$/],
  ['tower', '', 'mode1', 'mode', /^mode shape, normalised$/],
];
for (const [id, query, figure, shape, second] of LEGENDS) test(`@smoke model tool ${id} labels the undeformed and the ${shape} shape it overlays`, async ({ page }) => {
  await page.goto(`/en/tools/${id}/${query || '?'}${query ? '&' : ''}e2e=1`);
  await expect(page.getByTestId('certificate')).toBeVisible({ timeout: 30000 });
  const legend = page.getByTestId(`figure-${figure}`).getByTestId('viewer-legend');
  await expect(legend).toHaveAttribute('data-shape', shape);
  const items = (await legend.locator('li').allTextContents()).map(text => text.trim());
  expect(items[0]).toBe('undeformed');
  expect(items[1]).toMatch(second);
  if (shape === 'deformed') expect(Number(await legend.getAttribute('data-scale'))).toBeGreaterThan(1);
});

test('@smoke the model tool legend is translated', async ({ page }) => {
  await page.goto('/es/tools/outrigger/?e2e=1');
  const legend = page.getByTestId('figure-outrigger').getByTestId('viewer-legend');
  await expect(legend.locator('li').first()).toHaveText('sin deformar', { timeout: 30000 });
  await expect(legend.locator('li').nth(1)).toHaveText(/^deformada ×/);
});

for (const id of MODEL_IDS) test(`@smoke model tool ${id} draws its figures without tabs or editor chrome, and loads no WebGL viewer`, async ({ page }) => {
  await page.goto(`/en/tools/${id}/?e2e=1`);
  await expect(page.getByTestId('certificate')).toBeVisible({ timeout: 30000 });
  const board = page.getByTestId('figures');
  for (const figure of await board.locator('figure').all()) await expect(figure.locator('figcaption .fig-title')).toHaveCount(1);
  await expect(page.locator('main [role="tablist"], main canvas')).toHaveCount(0);
  await expect(board.locator('.sfv-mark, .sfv-navigation, .sfv-status, .axis-gizmo')).toHaveCount(0);
  await expect(board.getByText(/stabileo viewer/i)).toHaveCount(0);
});

const CERTIFICATE: Record<string, string> = { 'rc-column': 'unavailable' };

for (const id of MODEL_IDS) test(`@smoke model tool ${id} solves in the browser`, async ({ page }) => {
  await page.goto(`/en/tools/${id}/?e2e=1`);
  await expect(page.getByTestId('certificate')).toHaveAttribute('data-status', CERTIFICATE[id] ?? 'certified', { timeout: 30000 });
  await expect(page.getByTestId('figures').locator('svg').first()).toBeVisible();
});

const CLOSED_FORMS: [string, string, string, number][] = [
  ['rc-column', '?b=0.3&h=0.6&fc=30', 'squashLoad', 1e-9],
  ['rc-column', '?b=0.3&h=0.6&fc=30', 'balancedM', 1e-6],
  ['outrigger', '?position=0.3&storeys=30', 'topDrift', 1e-6],
  ['outrigger', '?position=0.3&storeys=30', 'columnForce', 1e-6],
  ['tower', '?topMass=100', 'f1', 1e-4],
  ['tower', '?topMass=100', 'bucklingFactor', 1e-4],
];
for (const [id, query, key, tolerance] of CLOSED_FORMS) test(`@smoke model tool ${id} ${key} matches its closed form in the browser`, async ({ page }) => {
  await page.goto(`/en/tools/${id}/${query}&e2e=1`);
  await expect(page.getByTestId(`reference-${key}`)).toBeVisible({ timeout: 30000 });
  near(await value(page, `readout-${key}`), await value(page, `reference-${key}`), tolerance);
});

test('@smoke the outrigger slider moves the result, its diagrams and the share link', async ({ page }) => {
  await page.goto('/en/tools/outrigger/?e2e=1');
  await expect(page.getByTestId('readout-topDrift')).toBeVisible({ timeout: 30000 });
  const before = await value(page, 'readout-topDrift');
  const drawn = await page.getByTestId('peak-outrigger').textContent();
  await page.getByTestId('param-position').fill('0.9');
  await expect.poll(() => value(page, 'readout-topDrift')).not.toBe(before);
  await expect(page.getByTestId('peak-outrigger')).not.toHaveText(drawn!);
  near(await value(page, 'peak-outrigger'), await value(page, 'readout-topDrift'), 1e-9);
  await expect(page.getByTestId('figures').locator('figure')).toHaveCount(2);
  near(await value(page, 'readout-topDrift'), await value(page, 'reference-topDrift'), 1e-6);
  expect(new URL(page.url()).searchParams.get('position')).toBe('0.9');
});

for (const [width, height] of [[360, 640], [390, 844], [844, 390], [820, 1180], [1280, 720], [1440, 900]]) {
  for (const id of MODEL_IDS) test(`@smoke model tool ${id} at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/en/tools/${id}/?e2e=1`);
    await expect(page.getByTestId('certificate')).toBeVisible({ timeout: 30000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await pageOverflow(page)).toEqual([]);
    const figures = (await page.getByTestId('figures').boundingBox())!;
    const form = (await page.locator('.tool-inputs form').boundingBox())!;
    if (width >= 992 || height <= 500) expect(figures.y).toBeLessThan(height <= 500 ? height - 120 : height / 3);
    else expect(figures.y).toBeGreaterThanOrEqual(form.y + form.height - 1);
    expect(await page.evaluate((check) => {
      const receives = new Function(`return (${check})`)() as (el: Element) => boolean;
      return [...document.querySelectorAll('main input, main select, main button, main a')].filter(el => {
        const b = el.getBoundingClientRect();
        return b.width > 0 && b.top >= 0 && b.bottom <= innerHeight / 2 && !receives(el);
      }).map(el => el.outerHTML.slice(0, 120));
    }, receivesPointer.toString())).toEqual([]);
    for (const control of await page.locator('main input, main select, main button, main a').all()) {
      if (!await control.isVisible()) continue;
      const box = (await control.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(await control.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12);
      await control.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      expect(await control.evaluate(receivesPointer), await control.evaluate(el => el.outerHTML.slice(0, 120))).toBe(true);
    }
  });
}

for (const locale of BUILD_PUBLIC_LOCALES) test(`@smoke the old examples index in ${locale} lands on the tools index, which lists every model`, async ({ page }) => {
  await page.goto(`/${locale}/examples/`);
  await expect(page).toHaveURL(new RegExp(`/${locale}/tools/$`));
  await expect(page.locator('h1')).toBeVisible();
  for (const id of MODEL_IDS) await expect(page.getByTestId(`card-${id}`)).toHaveCount(1);
  await expect(page.locator('#app .site-header [data-nav="tools"]')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#app .site-header [data-nav="examples"]')).toHaveCount(0);
  expect(await page.title()).toContain('Stabileo');
});
