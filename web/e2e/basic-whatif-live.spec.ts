/**
 * Dragging an Explore slider changes the diagram on screen as it goes: no frame between two steps
 * draws the structure without it, and the last frame is the solve of the last value.
 */
import { test, expect, chooseUnits } from './fixtures';
import { openAdvancedFunction } from './advanced-panel';

test.describe('@slow explore live', () => {
  test('a dragged load slider keeps the diagram drawn and ends on a fresh solve', async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => { try { localStorage.setItem('liveCalc', 'false'); } catch { /* private mode */ } });
    await page.goto('/app/basic?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 60_000 });
    await page.evaluate(() => window.__stabileoActions.loadExample('simply-supported'));
    await page.evaluate(() => window.__stabileoActions.solve());
    await page.getByTestId('rb-cmd-momentY').click();
    const frame = () => page.evaluate(() => window.__stabileo.screenFrame());
    await expect.poll(async () => (await frame()).diagram).toBe('moment');

    await openAdvancedFunction(page, 'whatif');
    const panel = page.getByTestId('whatif-panel');
    await expect(panel).toBeVisible();
    await expect.poll(async () => (await frame()).drawn).toBe(true);
    const before = (await frame()).maxMoment!;
    expect(before).toBeCloseTo(10 * 6 ** 2 / 8, 9);
    const distributed = () => page.evaluate(() => window.__stabileo.allLoads().find(load => load.type === 'distributed')!.data as { qI: number; qJ: number });
    const original = await distributed();

    // A slower machine: each solve then spans frames, so the frames between an edit and its solve are sampled.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 8 });
    const slider = panel.locator('input.wif-range').first();
    const samples = await slider.evaluate(async (el: HTMLInputElement) => {
      const seen: Array<{ drawn: boolean; held: boolean; diagram: string; maxMoment: number | null }> = [];
      let sampling = true;
      const sample = () => { seen.push(window.__stabileo.screenFrame()); if (sampling) requestAnimationFrame(sample); };
      requestAnimationFrame(sample);
      const frameDone = () => new Promise((r) => requestAnimationFrame(r));
      for (let v = 1.1; v <= 3.0001; v += 0.1) {
        el.value = v.toFixed(2);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        await frameDone();
        await frameDone();
      }
      const start = performance.now();
      while (window.__stabileo.screenFrame().held && performance.now() - start < 20_000) await frameDone();
      for (let i = 0; i < 10; i++) await frameDone();
      sampling = false;
      return seen;
    });

    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    expect(samples.length).toBeGreaterThan(30);
    expect(samples.filter((s) => !s.drawn || s.diagram !== 'moment')).toEqual([]);
    expect(samples.some((s) => s.held)).toBe(true);
    for (const [i, sample] of samples.entries()) expect(sample.maxMoment!).toBeGreaterThanOrEqual(i ? samples[i - 1]!.maxMoment! : before);
    const distinct = new Set(samples.map((s) => s.maxMoment!.toPrecision(9)));
    expect(distinct.size).toBeGreaterThan(5);

    await expect(panel.locator('.wif-val').first()).toHaveText('3.00×');
    await expect(panel.getByTestId('whatif-diagram-moment')).toHaveClass(/active/);
    expect(await distributed()).toMatchObject({ qI: 3 * original.qI, qJ: 3 * original.qJ });
    const last = await frame();
    expect(last.held).toBe(false);
    const fresh = await page.evaluate(() => window.__stabileo.freshMaxMoment());
    expect(fresh).not.toBeNull();
    expect(Math.abs(last.maxMoment! - fresh!)).toBeLessThan(1e-9 * Math.max(1, fresh!));
    expect(last.maxMoment!).toBeCloseTo(3 * 10 * 6 ** 2 / 8, 9);
    expect(last.maxMoment!).toBeGreaterThan(before);
  });
});

test('@slow the painted and freshly solved simple-span moments include midspan', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions && window.__stabileo.solverReady());
  await page.evaluate(() => window.__stabileoActions.loadExample('simply-supported'));
  await page.evaluate(() => window.__stabileoActions.solve());
  await page.getByTestId('rb-cmd-momentY').click();
  const moment = 10 * 6 ** 2 / 8;
  await expect.poll(() => page.evaluate(() => window.__stabileo.screenFrame().maxMoment)).toBeCloseTo(moment, 9);
  expect(await page.evaluate(() => window.__stabileo.freshMaxMoment())).toBeCloseTo(moment, 9);
});

test('@slow releasing a held diagram clears the idle canvas without a replacement solve', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('liveCalc', 'false'));
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions && window.__stabileo.solverReady());
  await page.evaluate(() => window.__stabileoActions.loadExample('simply-supported'));
  await page.keyboard.press('g');
  const clean = await page.locator('.viewport2d-wrapper canvas').first().evaluateHandle(async el => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const canvas = el as HTMLCanvasElement;
    return canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
  });
  await page.evaluate(() => window.__stabileoActions.solve());
  await page.getByTestId('rb-cmd-momentY').click();
  await expect.poll(() => page.evaluate(() => window.__stabileo.screenFrame().drawn)).toBe(true);
  const canvas = page.locator('.viewport2d-wrapper canvas').first();
  const repainted = await canvas.evaluate(async (el, clean) => {
    const surface = el as HTMLCanvasElement;
    const context = surface.getContext('2d')!;
    const { clearRect, stroke, moveTo, lineTo } = context;
    let lastPaint = performance.now();
    let path: DOMPoint[] = [], samples: DOMPoint[] = [];
    context.clearRect = (...bounds) => { lastPaint = performance.now(); clearRect.call(context, ...bounds); };
    context.moveTo = (x, y) => { path = []; moveTo.call(context, x, y); };
    context.lineTo = (x, y) => { path.push(context.getTransform().transformPoint(new DOMPoint(x, y))); lineTo.call(context, x, y); };
    context.stroke = () => {
      if (context.strokeStyle === '#e5482a' && context.lineWidth === 2 && path.length > 2) samples = path.slice(1, -1);
      stroke.call(context);
    };
    const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    const pixels = (ctx: CanvasRenderingContext2D) => samples.map(({ x, y }) =>
      Array.from(ctx.getImageData(Math.floor(x), Math.floor(y), 1, 1).data).join(','));
    try {
      window.__stabileoActions.holdScreen();
      await frame();
      await frame();
      while (performance.now() - lastPaint < 350) await frame();
      const held = pixels(context);
      const expected = samples.map(({ x, y }) => {
        const offset = 4 * (Math.floor(y) * clean.width + Math.floor(x));
        return Array.from(clean.data.slice(offset, offset + 4)).join(',');
      });
      const pending = window.__stabileo.screenFrame().held && !!document.querySelector('.viewport2d-wrapper .pending-result');
      window.__stabileoActions.releaseScreen();
      await frame();
      await frame();
      return { pending, held, expected, released: pixels(context) };
    } finally { Object.assign(context, { clearRect, stroke, moveTo, lineTo }); }
  }, clean);
  expect(repainted.pending).toBe(true);
  expect(repainted.held.length).toBeGreaterThan(0);
  expect(repainted.held).not.toEqual(repainted.expected);
  expect(repainted.released).toEqual(repainted.expected);
  await expect.poll(() => page.evaluate(() => window.__stabileo.screenFrame().drawn)).toBe(false);
  await expect(page.locator('.viewport2d-wrapper .pending-result')).toHaveCount(0);
});

test('@slow a pending moment diagram never connects its old forces to a moved endpoint', async ({ page, browser }) => {
  await page.addInitScript(() => localStorage.setItem('liveCalc', 'false'));
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions && window.__stabileo.solverReady());
  const canvas = page.locator('.viewport2d-wrapper canvas').first();
  const size = await canvas.evaluate(el => ({ width: (el as HTMLCanvasElement).width, height: (el as HTMLCanvasElement).height }));
  const sizeCanvas = async (target: typeof page) => {
    await target.addStyleTag({ content: `.viewport2d-wrapper { flex: none !important; width: ${size.width}px !important; height: ${size.height}px !important; }` });
    const surface = target.locator('.viewport2d-wrapper canvas').first();
    await expect(surface).toHaveAttribute('width', String(size.width));
    await expect(surface).toHaveAttribute('height', String(size.height));
  };
  await sizeCanvas(page);
  await page.evaluate(() => window.__stabileoActions.loadExample('simply-supported'));
  await page.evaluate(() => window.__stabileoActions.solve());
  await page.getByTestId('rb-cmd-momentY').click();
  await expect.poll(() => page.evaluate(() => window.__stabileo.screenFrame().drawn)).toBe(true);
  const observed = await canvas.evaluate(async element => {
    const canvas = element as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    const { moveTo, lineTo, stroke } = ctx;
    let first = NaN, last = NaN, segments = 0;
    const ends: number[][] = [];
    let path: DOMPoint[] = [], middle: DOMPoint | undefined;
    ctx.moveTo = (x, y) => { first = x; segments = 0; path = []; moveTo.call(ctx, x, y); };
    ctx.lineTo = (x, y) => { last = x; segments++; path.push(new DOMPoint(x, y)); lineTo.call(ctx, x, y); };
    ctx.stroke = () => {
      if (ctx.strokeStyle === '#e5482a' && segments > 1 && ctx.lineWidth === 2) {
        ends.push([first, last]);
        middle = ctx.getTransform().transformPoint(path[Math.floor(path.length / 2)]);
      }
      stroke.call(ctx);
    };
    const paint = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    try {
      const file = JSON.parse(window.__stabileo.serializeProject());
      const bar = file.snapshot.elements[0][1];
      const expected = [bar.nodeI, bar.nodeJ].map(id => window.__stabileo.nodeScreenPos(id)!.x - canvas.getBoundingClientRect().left);
      window.__stabileoActions.holdScreen();
      await paint();
      const original = ends.splice(0);
      if (!middle) throw Error('No painted moment curve');
      const { x, y } = middle;
      const patch = () => Array.from(ctx.getImageData(Math.floor(x) - 2, Math.floor(y) - 2, 5, 5).data).join(',');
      const previousPixels = patch();
      const tip = file.snapshot.nodes.find(([id]: [number]) => id === bar.nodeJ)[1];
      window.__stabileoActions.moveNode(tip.id, tip.x + 1, tip.y, tip.z ?? 0);
      await paint();
      const movedPixels = patch();
      const after = ends.splice(0);
      const frame = window.__stabileo.screenFrame();
      return { changed: movedPixels !== previousPixels, x, y, movedPixels, original, expected, after, frame,
        movedImage: canvas.toDataURL(), node: { id: tip.id, x: tip.x + 1, y: tip.y, z: tip.z ?? 0 } };
    } finally {
      Object.assign(ctx, { moveTo, lineTo, stroke });
    }
  });
  expect(observed.original.length).toBeGreaterThan(0);
  for (const endpoints of observed.original) expect(endpoints).toEqual(observed.expected);
  expect(observed.changed).toBe(true);
  const reference = await browser.newPage({ viewport: page.viewportSize()! });
  try {
    await reference.addInitScript(() => localStorage.setItem('liveCalc', 'false'));
    await reference.goto(page.url());
    await reference.waitForFunction(() => !!window.__stabileoActions && window.__stabileo.solverReady());
    await reference.evaluate(async node => {
      await window.__stabileoActions.loadExample('simply-supported');
      window.__stabileoActions.moveNode(node.id, node.x, node.y, node.z);
    }, observed.node);
    const referenceCanvas = reference.locator('.viewport2d-wrapper canvas').first();
    await sizeCanvas(reference);
    const clean = await referenceCanvas.evaluate(async (el, { x, y }) => {
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const canvas = el as HTMLCanvasElement;
      const pixels = canvas.getContext('2d')!.getImageData(Math.floor(x) - 2, Math.floor(y) - 2, 5, 5).data;
      return { patch: Array.from(pixels).join(','), image: canvas.toDataURL(), drawn: window.__stabileo.screenFrame().drawn };
    }, { x: observed.x, y: observed.y });
    expect(clean.drawn).toBe(false);
    expect(observed.movedPixels).toBe(clean.patch);
    expect(observed.movedImage === clean.image).toBe(true);
  } finally {
    await reference.close();
  }
  expect(observed.after).toEqual([]);
  expect(observed.frame).toMatchObject({ held: false, drawn: false });
});

test('@slow disabling live calculation cancels the queued edit solve', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions && window.__stabileo.solverReady());
  await page.evaluate(() => window.__stabileoActions.loadExample('simply-supported'));
  await page.evaluate(() => window.__stabileoActions.solve());
  await page.clock.install();
  const starts = () => page.evaluate(() => window.__stabileo.solveCount());
  const before = await starts();
  await page.evaluate(async () => {
    const actions = window.__stabileoActions;
    actions.setLiveCalc(true);
    const file = JSON.parse(window.__stabileo.serializeProject());
    const node = file.snapshot.nodes[1][1];
    actions.moveNode(node.id, node.x + 1, node.y, node.z ?? 0);
    await Promise.resolve();
    actions.setLiveCalc(false);
  });
  await page.clock.runFor(500);
  expect(await starts()).toBe(before);
  expect(await page.evaluate(() => window.__stabileo.viewportPick().hasResults)).toBe(false);
  await page.evaluate(() => {
    const actions = window.__stabileoActions;
    actions.setLiveCalc(true);
    const node = JSON.parse(window.__stabileo.serializeProject()).snapshot.nodes[1][1];
    actions.moveNode(node.id, node.x + 1, node.y, node.z ?? 0);
  });
  await page.clock.runFor(500);
  await expect.poll(starts).toBeGreaterThan(before);
});

test('@slow axial paint shows the opposite forces on a fixed bar under a central axial load', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions && window.__stabileo.solverReady());
  await page.evaluate(async () => {
    await window.__stabileoActions.loadExample('simply-supported');
    const file = JSON.parse(window.__stabileo.serializeProject());
    for (const [, support] of file.snapshot.supports) support.type = 'fixed';
    const [id] = file.snapshot.elements[0];
    file.snapshot.loads = [{ type: 'pointOnElement', data: { id: 1, elementId: id, a: 3, px: 10, p: 0 } }];
    if (!window.__stabileoActions.loadProject(file)) throw Error('Bar reopen failed');
    await window.__stabileoActions.solve();
  });
  await openAdvancedFunction(page, 'whatif');
  const labels = await page.locator('.viewport2d-wrapper canvas').first().evaluateHandle(el => {
    const ctx = (el as HTMLCanvasElement).getContext('2d')!;
    const texts = new Set<string>();
    const styles = getComputedStyle(el);
    const colors = ['--st-tension', '--st-compression'].map(key => styles.getPropertyValue(key).trim());
    const mixed = '#' + [1, 3, 5].map(i => Math.round(colors.reduce((sum, color) => sum + parseInt(color.slice(i, i + 2), 16), 0) / 2).toString(16).padStart(2, '0')).join('');
    const stroke = ctx.stroke.bind(ctx);
    ctx.stroke = new Proxy(stroke, { apply(draw, receiver, args) {
      if (ctx.strokeStyle === mixed) texts.add('mixed member stroke');
      return Reflect.apply(draw, receiver, args);
    } });
    const clear = ctx.clearRect.bind(ctx);
    ctx.clearRect = (...args) => { texts.clear(); clear(...args); };
    const draw = ctx.fillText.bind(ctx);
    ctx.fillText = (label, ...args) => { texts.add(label); draw(label, ...args); };
    return texts;
  });
  await page.getByTestId('whatif-paint-axial').click();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect.poll(() => labels.evaluate(s => s.has('mixed member stroke'))).toBe(true);
  await expect.poll(() => labels.evaluate(s => [...s].some(label => /-5\.0.*\+5\.0|\+5\.0.*-5\.0/.test(label)))).toBe(true);
});

test('@slow a pending Explore result keeps the solved hinge until the edited member is solved', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions && window.__stabileo.solverReady());
  await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
  await page.evaluate(() => window.__stabileoActions.solve());
  await page.getByTestId('rb-cmd-momentY').click();
  await openAdvancedFunction(page, 'whatif');
  await page.getByTestId('whatif-tab-members').click();
  await page.getByTestId('whatif-member-1').getByRole('button').first().click();
  const end = page.getByTestId('whatif-end-1-j');
  await expect(end).toHaveValue('none');
  await expect.poll(() => page.evaluate(() => window.__stabileo.screenFrame())).toMatchObject({ drawn: true, held: false });
  const observed = await end.evaluate(async sel => {
    const canvas = document.querySelector<HTMLCanvasElement>('.viewport2d-wrapper canvas')!;
    const ctx = canvas.getContext('2d')!;
    const { fill, arc } = ctx;
    let circle = false, hinges = 0;
    ctx.arc = function (...args) { circle = true; arc.apply(this, args); };
    ctx.fill = new Proxy(fill, {
      apply(target, receiver, args) {
        if (circle && ctx.fillStyle === '#0a0a1e') hinges++;
        circle = false;
        return Reflect.apply(target, receiver, args);
      },
    });
    const next = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    const schedule = window.setTimeout.bind(window);
    const queued: Array<() => void> = [];
    try {
      window.setTimeout = (handler, delay, ...args) => {
        if (delay !== 0 || typeof handler !== 'function') return schedule(handler, delay, ...args);
        queued.push(() => handler(...args));
        return -queued.length;
      };
      const select = sel as HTMLSelectElement;
      select.value = 'hinge';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      for (let i = 0; i < 5; i++) await next();
      const held = window.__stabileo.screenFrame().held;
      const edited = window.__stabileo.memberStatement(1)?.releaseJ?.mz;
      const pendingHinges = hinges;
      window.setTimeout = schedule;
      for (const run of queued) run();
      for (let i = 0; i < 120 && (window.__stabileo.screenFrame().held || hinges === pendingHinges); i++) await next();
      return { held, edited, pendingHinges, finalHinges: hinges - pendingHinges, final: window.__stabileo.screenFrame() };
    } finally {
      window.setTimeout = schedule;
      Object.assign(ctx, { arc, fill });
    }
  });
  expect(observed).toMatchObject({ held: true, edited: true, pendingHinges: 0, final: { held: false, drawn: true } });
  expect(observed.finalHinges).toBeGreaterThan(0);
});

test('@slow inspecting Explore preserves verification and the solved model', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('liveCalc', 'false'));
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions && window.__stabileo.solverReady());
  await page.evaluate(() => window.__stabileoActions.loadExample('rc-beam-flexure'));
  await page.evaluate(() => window.__stabileoActions.solve());
  await page.evaluate(async () => {
    await window.__stabileoActions.computeDemands();
    await window.__stabileoActions.codeCheck();
  });
  const verified = () => page.evaluate(() => window.__stabileo.elementIds().map(id => window.__stabileo.displayRatio(id)));
  expect((await verified()).some(v => typeof v === 'number' && Number.isFinite(v) && v > 0)).toBe(true);
  const publication = () => page.evaluate(() => [
    window.__stabileo.elementIds().map(id => window.__stabileo.displayRatio(id)),
    window.__stabileo.analysisRevision(), window.__stabileo.modelVersion(), window.__stabileo.solveCount(),
  ]);
  const original = await publication();
  await openAdvancedFunction(page, 'whatif');
  await expect(page.getByTestId('whatif-response')).toBeVisible();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await publication()).toEqual(original);
  await page.getByTestId('adv-close').click();
  expect(await publication()).toEqual(original);
});

for (const source of ['combination', 'moving train'] as const) {
  test('@slow axial paint labels both signs of the selected ' + source + ' envelope', async ({ page }) => {
    await page.goto('/app/basic?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions && window.__stabileo.solverReady());
    await page.evaluate(async source => {
      await window.__stabileoActions.loadExample('simply-supported');
      const file = JSON.parse(window.__stabileo.serializeProject());
      const tip = file.snapshot.nodes[1][1];
      if (source === 'moving train') {
        tip.x = 4;
        tip.y = 3;
      } else {
        file.snapshot.loads = [3, -7].map((fx, i) => ({
          type: 'nodal', data: { id: i + 1, caseId: i + 1, nodeId: tip.id, fx, fz: 0, my: 0 },
        }));
        file.snapshot.combinations = [1, 2].map(id => ({ id, name: 'Case ' + id, factors: [{ caseId: id, factor: 1 }] }));
      }
      if (!window.__stabileoActions.loadProject(file)) throw Error('Envelope model reopen failed');
      await window.__stabileoActions.solve();
    }, source);
    if (source === 'moving train') {
      await openAdvancedFunction(page, 'trainLoad');
      await page.getByTestId('adv-train-select').selectOption({ index: 1 });
      await expect(page.locator('.adv-result-btn.small.active')).toBeVisible();
    } else {
      await openAdvancedFunction(page, 'loadStates');
      const enable = page.getByTestId('load-states-enable');
      if (await enable.isVisible()) await enable.click();
      const solve = page.getByTestId('load-states-solve');
      if (await solve.isVisible()) await solve.click();
      await page.getByTestId('load-states-envelope').click();
    }
    const labels = await page.locator('.viewport2d-wrapper canvas').first().evaluateHandle(el => {
      const ctx = (el as HTMLCanvasElement).getContext('2d')!;
      const labels = new Set<string>();
      const clear = ctx.clearRect.bind(ctx);
      ctx.clearRect = (...args) => { labels.clear(); clear(...args); };
      const draw = ctx.fillText.bind(ctx);
      ctx.fillText = (label, ...args) => { labels.add(label); draw(label, ...args); };
      (document.activeElement as HTMLElement)?.blur();
      return labels;
    });
    await page.keyboard.press('8');
    await expect.poll(() => page.evaluate(() => window.__stabileo.diagramType())).toBe('axialColor');
    const expected = source === 'combination' ? '-7.0 kN / +3.0 kN' : '-60.0 kN / +60.0 kN';
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await labels.evaluate(set => [...set])).toContain(expected);
  });
}

test('@slow known wrong result: #2491 Explore identifies the held paint and results', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions && window.__stabileo.solverReady());
  await page.evaluate(() => window.__stabileoActions.loadExample('simply-supported'));
  await page.evaluate(() => window.__stabileoActions.solve());
  await openAdvancedFunction(page, 'whatif');
  const paint = page.getByTestId('whatif-paint-axial');
  await paint.click();
  await page.evaluate(() => window.__stabileoActions.holdScreen());
  await expect.poll(() => page.evaluate(() => window.__stabileo.screenFrame().held)).toBe(true);
  await expect(paint).toHaveClass(/active/);
  await expect(page.getByTestId('whatif-show-results')).toHaveAttribute('aria-pressed', 'true');
});

test('@slow explore live clears a painted interior peak when live calculation is disabled during an edit', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions);
  await page.evaluate(() => window.__stabileoActions.loadExample('simply-supported'));
  await page.evaluate(() => window.__stabileoActions.setLiveCalc(true));
  await page.evaluate(() => window.__stabileoActions.solve());
  await page.getByTestId('rb-cmd-momentY').click();
  const frame = () => page.evaluate(() => window.__stabileo.screenFrame());
  await expect.poll(async () => (await frame()).maxMoment).toBeCloseTo(10 * 6 ** 2 / 8, 9);
  expect(await page.evaluate(() => window.__stabileo.freshMaxMoment())).toBeCloseTo(10 * 6 ** 2 / 8, 9);
  const held = await page.evaluate(async () => {
    window.__stabileoActions.updateSection(1, { iy: 0.000196 });
    for (let i = 0; i < 10; i++) {
      await new Promise(requestAnimationFrame);
      const painted = window.__stabileo.screenFrame();
      if (painted.held) {
        const drawn = window.__stabileo.hasDrawnResults();
        window.__stabileoActions.setLiveCalc(false);
        return { ...painted, drawn };
      }
    }
    return window.__stabileo.screenFrame();
  });
  expect(held).toMatchObject({ drawn: true, held: true, diagram: 'moment' });
  await expect.poll(frame).toMatchObject({ drawn: false, held: false, diagram: 'none', maxMoment: null });
  await page.evaluate(async () => {
    await new Promise(resolve => setTimeout(resolve, 600));
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  expect(await frame()).toMatchObject({ drawn: false, held: false, diagram: 'none', maxMoment: null });
  expect(await page.evaluate(() => window.__stabileo.hasDrawnResults())).toBe(false);
});

test('@slow #1927 the point probe reads the moment before and after a live re-solve, and nothing on the held canvas', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.evaluate(() => window.__stabileoActions.loadExample('simply-supported'));
  await page.evaluate(() => window.__stabileoActions.setLiveCalc(true));
  await page.evaluate(() => window.__stabileoActions.solve());
  await page.getByTestId('rb-cmd-momentY').click();
  await expect.poll(() => page.evaluate(() => window.__stabileo.screenFrame().diagram)).toBe('moment');
  await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T12:00:01Z'));
  const labels = await page.evaluateHandle(() => {
    const captured: string[] = [];
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(...args) {
      if (/kN·m\b/.test(args[0])) captured.push(args[0]);
      return fillText.apply(this, args);
    };
    return captured;
  });
  const probe = async () => {
    await labels.evaluate(values => { values.length = 0; });
    await page.evaluate(() => {
      const h = window.__stabileo;
      const ends = h.elementEnds(h.elementIds()[0])!;
      const a = h.nodeScreenPos(ends.i)!, b = h.nodeScreenPos(ends.j)!;
      document.querySelector('.viewport2d-wrapper > canvas')!.dispatchEvent(new MouseEvent('mousemove', {
        clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2, bubbles: true,
      }));
    });
    await page.clock.runFor(32);
    return labels.evaluate(values => [...values]);
  };
  const moment = async () => {
    const values = await probe();
    const label = values.find(value => value.startsWith('M = '));
    expect(label).toMatch(/^M = [\d.,]+ kN·m\b/);
    const moment = Number(label!.split(' ')[2]!.replace(',', '.'));
    expect(values.some(value => /^[-+\d.,]+ kN·m\b/.test(value) && Number(value.split(' ')[0]!.replace(',', '.')) === moment), JSON.stringify(values)).toBe(true);
    return moment;
  };
  expect(await moment()).toBe(45);
  await page.evaluate(() => window.__stabileoActions.updateLoad(1, { qI: -20, qJ: -20 }));
  await page.clock.runFor(16);
  expect(await page.evaluate(() => window.__stabileo.screenFrame().held)).toBe(true);
  expect(await page.evaluate(() => window.__stabileo.hasDrawnResults())).toBe(true);
  expect((await probe()).some(value => value.startsWith('M = '))).toBe(false);
  await expect.poll(async () => {
    await page.clock.runFor(64);
    return page.evaluate(() => window.__stabileo.screenFrame().held);
  }).toBe(false);
  expect(await moment()).toBe(90);
});

test('@slow #1927 both envelope branches are labelled on hover and click', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.evaluate(() => window.__stabileoActions.loadModelData({
    name: 'Opposite tip loads',
    materials: [{ id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5 }],
    sections: [{ id: 1, name: 'Beam', a: 0.01, iy: 0.0001, iz: 0.0001, j: 0.00001 }],
    nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 4, y: 0, z: 0 }],
    elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }],
    supports: [{ id: 1, nodeId: 1, type: 'fixed' }],
    loads: [-10, 5].map((fz, i) => ({ type: 'nodal', data: { id: i + 1, nodeId: 2, fx: 0, fz, my: 0, caseId: i + 1 } })),
    plates: [], quads: [], constraints: [],
    loadCases: [{ id: 1, name: 'Down', type: 'D' }, { id: 2, name: 'Up', type: 'L' }],
    combinations: [1, 2].map(id => ({ id, name: 'Unit ' + id, factors: [{ caseId: id, factor: 1 }] })),
  }));
  await page.getByTestId('rb-cmd-load').click();
  await page.locator('.combos-fold > summary').click();
  await page.getByTestId('load-cases-toggle').check();
  await page.getByTestId('selfweight-toggle').uncheck();
  await page.evaluate(() => window.__stabileoActions.solve());
  await page.getByTestId('rb-cmd-momentY').click();
  await page.getByTestId('results-view-bar').locator('select').first().selectOption('envelope');
  const labels = await page.evaluateHandle(() => {
    const values = new Set<string>();
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    let canvas: HTMLCanvasElement | null = null;
    CanvasRenderingContext2D.prototype.clearRect = function(...args) {
      if (this.canvas === canvas) values.clear();
      return clear.apply(this, args);
    };
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(...args) {
      if (args[0].startsWith('M ')) { canvas = this.canvas; values.add(args[0]); }
      return fillText.apply(this, args);
    };
    return values;
  });
  const midpoint = await page.evaluate(() => {
    const a = window.__stabileo.nodeScreenPos(1)!, b = window.__stabileo.nodeScreenPos(2)!;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  });
  const check = async () => {
    await expect.poll(() => labels.evaluate(values => [...values].flatMap(label => {
      const match = /^M (Min|Max) = ([-\d.,]+) kN·m$/.exec(label);
      return match ? [[match[1], Number(match[2]!.replace(',', '.'))]] : [];
    }).sort())).toEqual([['Max', 5 * 2], ['Min', -10 * 2]]);
  };
  await page.mouse.move(midpoint.x, midpoint.y);
  await check();
  await page.mouse.click(midpoint.x, midpoint.y);
  await page.mouse.move(midpoint.x, midpoint.y - 40);
  await labels.evaluate(values => values.clear());
  await page.mouse.move(midpoint.x + 3, midpoint.y - 41);
  await check();
  await page.getByTestId('rb-settings').click();
  await chooseUnits(page, 'MKS', 'cfg-units');
  await expect.poll(() => labels.evaluate(values => [...values].filter(label => label.endsWith(' tf·m')).sort()))
    .toEqual([expect.stringMatching(/^M Max = 1[.,]02/), expect.stringMatching(/^M Min = -2[.,]04/)]);

});

async function loadXZCantilever(page: import('@playwright/test').Page, inclined: boolean) {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => window.__stabileo?.solverReady());
  await page.evaluate(async inclined => {
    await window.__stabileoActions.loadExample('cantilever-point');
    const file = JSON.parse(window.__stabileo.serializeProject());
    file.snapshot.drawPlane2D = 'xz';
    for (const [, node] of file.snapshot.nodes) {
      node.z = 1 + (inclined ? node.x / 2 : 0);
      node.y = 0;
    }
    const load = file.snapshot.loads[0];
    load.type = 'nodal3d';
    load.data = { ...load.data, fy: 0, mx: 0, mz: 0 };
    await window.__stabileoActions.loadProject(file);
    await window.__stabileoActions.solve();
  }, inclined);
  expect(await page.evaluate(() => window.__stabileo.verticalReaction2D())).toBeCloseTo(15, 9);
}

test('@slow #1927 node hover uses the drawn XZ coordinates and the support reaction at that node', async ({ page }) => {
  await loadXZCantilever(page, false);
  await page.getByTestId('rb-cmd-none').click();
  await page.getByTestId('rb-cmd-select').click();
  const point = await page.evaluate(() => window.__stabileo.nodeScreenPos(1)!);
  const text = await page.evaluateHandle(() => {
    const lines: string[] = [];
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(...args) { lines.push(args[0]); return fill.apply(this, args); };
    return lines;
  });
  await page.mouse.move(point.x, point.y);
  await expect.poll(() => text.evaluate(lines => [...new Set(lines)].slice(-50))).toContain('Node 1');
  await expect.poll(() => text.evaluate(lines => lines.findLast(line => /^R:/.test(line))))
    .toMatch(/^R: -?0(?:[.,]0+)?; 15(?:[.,]0+)?(?: ± [^ ]+)? kN$/);
  await expect.poll(() => text.evaluate(lines => lines.some(line => /^\(0(?:[.,]0+)?, 1(?:[.,]0+)?\) m/.test(line)))).toBe(true);
  const tip = await page.evaluate(() => window.__stabileo.nodeScreenPos(2)!);
  await page.mouse.move(tip.x, tip.y);
  await expect.poll(() => text.evaluate(lines => lines.includes('Node 2'))).toBe(true);
  await text.evaluate(lines => { lines.length = 0; });
  await page.mouse.move(tip.x + 1, tip.y);
  await expect.poll(() => text.evaluate(lines => lines.includes('Node 2'))).toBe(true);
  expect(await text.evaluate(lines => lines.some(line => /^R:/.test(line)))).toBe(false);
});

test('@slow #1927 — the XZ section marker is perpendicular to the inclined member on the canvas', async ({ page }) => {
  await loadXZCantilever(page, true);
  await openAdvancedFunction(page, 'stress');
  const endpoints = await page.evaluate(() => [window.__stabileo.nodeScreenPos(1)!, window.__stabileo.nodeScreenPos(2)!]);
  const [a, b] = endpoints;
  const segments = await page.evaluateHandle(() => {
    const lines: number[][] = [];
    let start: [number, number] | undefined;
    const proto = CanvasRenderingContext2D.prototype;
    const move = proto.moveTo, line = proto.lineTo;
    proto.moveTo = function(x, y) {
      start = this.strokeStyle === '#4ecdc4' && this.lineWidth === 2 ? [x, y] : undefined;
      return move.call(this, x, y);
    };
    proto.lineTo = function(x, y) {
      if (start) lines.push([x - start[0], y - start[1]]);
      start = undefined;
      return line.call(this, x, y);
    };
    return lines;
  });
  await page.mouse.click((a.x + b.x) / 2, (a.y + b.y) / 2);
  await expect.poll(() => segments.evaluate(lines => lines.length)).toBeGreaterThan(0);
  const [dx, dy] = await segments.evaluate(lines => lines.at(-1)!);
  const bx = b.x - a.x, by = b.y - a.y;
  expect(Math.abs(by)).toBeGreaterThan(1);
  expect((dx * bx + dy * by) / (Math.hypot(dx, dy) * Math.hypot(bx, by))).toBeCloseTo(0, 9);
});

async function loadTwoPointEnvelope(page: import('@playwright/test').Page) {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => window.__stabileo?.solverReady());
  await page.evaluate(() => window.__stabileoActions.loadModelData({
    name: 'Two point loads',
    materials: [{ id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }],
    sections: [{ id: 1, name: 'Beam', a: 0.01, iy: 0.0001, iz: 0.0001, j: 0.00001, b: 0.1, h: 0.2, shape: 'rect' }],
    nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 6, y: 0, z: 0 }],
    elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }],
    supports: [{ id: 1, nodeId: 1, type: 'fixed' }, { id: 2, nodeId: 2, type: 'fixed' }],
    loads: [1, 5].map((a, i) => ({ type: 'pointOnElement', data: { id: i + 1, elementId: 1, a, p: -10, caseId: i + 1 } })),
    plates: [], quads: [], constraints: [],
    loadCases: [{ id: 1, name: 'Near', type: 'D' }, { id: 2, name: 'Far', type: 'L' }],
    combinations: [1, 2].map(id => ({ id, name: 'Unit ' + id, factors: [{ caseId: id, factor: 1 }] })),
  }));
  await page.getByTestId('rb-cmd-load').click();
  await page.locator('.combos-fold > summary').click();
  await page.getByTestId('load-cases-toggle').check();
  await page.getByTestId('selfweight-toggle').uncheck();
  await page.evaluate(() => window.__stabileoActions.solve());
  await page.getByTestId('rb-cmd-momentY').click();
  await page.getByTestId('results-view-bar').locator('select').first().selectOption('envelope');
}

async function clickAtThreeQuarters(page: import('@playwright/test').Page) {
  const at = await page.evaluate(() => {
    const a = window.__stabileo.nodeScreenPos(1)!, b = window.__stabileo.nodeScreenPos(2)!;
    return { x: a.x + 0.75 * (b.x - a.x), y: a.y + 0.75 * (b.y - a.y) };
  });
  await page.mouse.click(at.x, at.y);
}

test('@slow #1927 the section panel computes no stresses from an envelope, which is no load state', async ({ page }) => {
  await loadTwoPointEnvelope(page);
  await openAdvancedFunction(page, 'stress');
  await clickAtThreeQuarters(page);
  await expect(page.getByTestId('stress-envelope-no-state')).toBeVisible();
  await expect(page.getByTestId('stress-envelope-no-state')).toContainText(/envolvente|envelope/i);
});

for (const inclined of [true, false]) {
  test(`@slow #1927 a point load clicked onto ${inclined ? 'an inclined' : 'a level'} member in the XZ plane lands where it was clicked`, async ({ page }) => {
    await loadXZCantilever(page, inclined);
    await page.getByTestId('rb-cmd-load').click();
    const before = await page.evaluate(() => window.__stabileo.allLoads().filter(l => l.type === 'pointOnElement').length);
    const at = await page.evaluate(() => {
      const a = window.__stabileo.nodeScreenPos(1)!, b = window.__stabileo.nodeScreenPos(2)!;
      return { x: a.x + 0.5 * (b.x - a.x), y: a.y + 0.5 * (b.y - a.y) };
    });
    await page.mouse.click(at.x, at.y);
    await expect.poll(() => page.evaluate(() => window.__stabileo.allLoads().filter(l => l.type === 'pointOnElement').length)).toBe(before + 1);
    const placed = await page.evaluate(() => {
      const nodes = new Map<number, { x: number; y: number; z: number }>(JSON.parse(window.__stabileo.serializeProject()).snapshot.nodes);
      const i = nodes.get(1)!, j = nodes.get(2)!;
      const load = window.__stabileo.allLoads().filter(l => l.type === 'pointOnElement').at(-1)!;
      return { a: (load.data as { a: number }).a, length: Math.hypot(j.x - i.x, j.y - i.y, j.z - i.z) };
    });
    expect(placed.length).toBeGreaterThan(1);
    expect(placed.a / placed.length).toBeCloseTo(0.5, 2);
  });
}

test('@slow #1927 the flexure check takes no demand from an envelope, which is no load state', async ({ page }) => {
  await loadTwoPointEnvelope(page);
  await openAdvancedFunction(page, 'cirsocFlex');
  const mu = page.getByText('Mu [kN·m]', { exact: true }).locator('..').locator('input');
  const before = await mu.inputValue();
  await page.getByTestId('flex-pick-loads').click();
  await expect(page.locator('.fp-note-live')).toBeVisible();
  await clickAtThreeQuarters(page);
  await expect(page.locator('.fp-note-live')).toHaveCount(0);
  await expect(page.locator('.fp-note').filter({ hasText: /envelope/i })).toBeVisible();
  expect(await mu.inputValue()).toBe(before);
});

test('@slow #1927 the flexure check takes its demand from a chosen combination', async ({ page }) => {
  await loadTwoPointEnvelope(page);
  await page.getByTestId('results-view-bar').locator('select').first().selectOption('combo_2');
  await openAdvancedFunction(page, 'cirsocFlex');
  const mu = page.getByText('Mu [kN·m]', { exact: true }).locator('..').locator('input');
  await page.getByTestId('flex-pick-loads').click();
  await clickAtThreeQuarters(page);
  await expect(page.locator('.fp-note-live')).toHaveCount(0);
  await expect(page.locator('.fp-note').filter({ hasText: /member|barra/i })).toBeVisible();
  expect(Math.abs(Number(await mu.inputValue()))).toBeCloseTo(35 / 18, 1);
});

test('@slow #1927 the stress colour map paints no stresses from an envelope, which is no load state', async ({ page }) => {
  await loadTwoPointEnvelope(page);
  await page.getByTestId('rb-cmd-stress').click();
  await expect.poll(() => page.evaluate(() => window.__stabileo.diagramType())).toBe('colorMap');
  await expect(page.getByTestId('colour-map-envelope-no-state')).toBeVisible();
  await expect(page.locator('.cs-legend')).toHaveCount(0);
});

test('@slow #1927 the stress colour map paints a chosen combination', async ({ page }) => {
  await loadTwoPointEnvelope(page);
  await page.getByTestId('results-view-bar').locator('select').first().selectOption('combo_2');
  await page.getByTestId('rb-cmd-stress').click();
  await expect(page.locator('.cs-legend')).toBeVisible();
  await expect(page.getByTestId('colour-map-envelope-no-state')).toHaveCount(0);
});

test('@slow #1927 a moment reads with one sign in a combination and in the envelope: hover, click, section panel and diagram labels', async ({ page }) => {
  await loadTwoPointEnvelope(page);
  const texts = await page.evaluateHandle(() => {
    const values = new Set<string>();
    const canvas = document.querySelector('.viewport2d-wrapper > canvas');
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function(...args) {
      if (this.canvas === canvas) values.clear();
      return clear.apply(this, args);
    };
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(...args) {
      if (this.canvas === canvas) values.add(args[0]);
      return fillText.apply(this, args);
    };
    return values;
  });
  const at = await page.evaluate(() => {
    const a = window.__stabileo.nodeScreenPos(1)!, b = window.__stabileo.nodeScreenPos(2)!;
    return { x: a.x + 0.75 * (b.x - a.x), y: a.y + 0.75 * (b.y - a.y) };
  });
  const num = (s: string) => Number(s.replace(',', '.'));
  const read = () => texts.evaluate(values => [...values]);
  const probe = async (pattern: RegExp) => {
    await expect.poll(async () => (await read()).some(v => pattern.test(v))).toBe(true);
    return (await read()).flatMap(v => { const m = pattern.exec(v); return m ? [m.slice(1)] : []; });
  };
  const labels = async () => {
    await expect.poll(async () => (await read()).some(v => /^-?[\d.,]+ kN·m$/.test(v))).toBe(true);
    return (await read()).filter(v => /^-?[\d.,]+ kN·m$/.test(v)).map(v => num(v.split(' ')[0]!));
  };
  const hoverAndClick = async (pattern: RegExp) => {
    await page.mouse.move(at.x, at.y);
    const hovered = await probe(pattern);
    await page.mouse.click(at.x, at.y);
    await page.mouse.move(at.x, at.y - 40);
    await texts.evaluate(values => values.clear());
    await page.mouse.move(at.x + 3, at.y - 41);
    const clicked = await probe(pattern);
    await page.mouse.click(at.x, at.y - 120);
    return { hovered, clicked };
  };

  const envelope = await hoverAndClick(/^M (Min|Max) = ([-\d.,]+) kN·m$/);
  for (const reading of [envelope.hovered, envelope.clicked]) {
    const byName = Object.fromEntries(reading.map(([name, v]) => [name, num(v!)]));
    expect(byName.Min).toBeCloseTo(-5 / 18, 2);
    expect(byName.Max).toBeCloseTo(35 / 18, 2);
  }
  const envelopeLabels = await labels();
  expect(envelopeLabels).toContain(-6.94);
  expect(envelopeLabels).not.toContain(6.94);
  expect(envelopeLabels).toContain(2.31);
  expect(envelopeLabels).not.toContain(-2.31);

  await page.getByTestId('results-view-bar').locator('select').first().selectOption('combo_1');
  await texts.evaluate(values => values.clear());
  const combination = await hoverAndClick(/^M = ([-\d.,]+) kN·m$/);
  for (const reading of [combination.hovered, combination.clicked]) {
    expect(reading).toHaveLength(1);
    expect(num(reading[0]![0]!)).toBeCloseTo(-5 / 18, 2);
  }
  const combinationLabels = await labels();
  expect(combinationLabels).toContain(-6.94);
  expect(combinationLabels).not.toContain(6.94);
  expect(combinationLabels).toContain(-1.39);
  expect(combinationLabels).not.toContain(1.39);

  await openAdvancedFunction(page, 'stress');
  await page.mouse.click(at.x, at.y);
  const panelMoment = page.locator('.ssp-force').filter({ has: page.locator('.ssp-force-label', { hasText: /^M$/ }) }).locator('.ssp-force-value');
  await expect(panelMoment).toHaveText(/kN·m/);
  expect(num((await panelMoment.innerText()).split(' ')[0]!)).toBeCloseTo(-5 / 18, 2);
});

test('@slow #1927 hovering a withheld envelope stress map gives the envelope reason, not a diagram-extrema notice', async ({ page }) => {
  await loadTwoPointEnvelope(page);
  await page.getByTestId('rb-cmd-stress').click();
  await expect(page.getByTestId('colour-map-envelope-no-state')).toBeVisible();
  const texts = await page.evaluateHandle(() => {
    const values: string[] = [];
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(...args) {
      values.push(args[0]);
      return fillText.apply(this, args);
    };
    return values;
  });
  const at = await page.evaluate(() => {
    const a = window.__stabileo.nodeScreenPos(1)!, b = window.__stabileo.nodeScreenPos(2)!;
    return { x: a.x + 0.75 * (b.x - a.x), y: a.y + 0.75 * (b.y - a.y) };
  });
  await page.mouse.move(at.x, at.y);
  const reason = await page.getByTestId('colour-map-envelope-no-state').innerText();
  await expect.poll(() => texts.evaluate(values => values.some(v => v.startsWith('x/L')))).toBe(true);
  const drawn = await texts.evaluate(values => [...values]);
  expect(drawn).toContain(reason.trim());
  expect(drawn.some(v => /extrem/i.test(v))).toBe(false);
});
