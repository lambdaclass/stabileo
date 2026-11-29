/**
 * Dragging an Explore slider changes the diagram on screen as it goes: no frame between two steps
 * draws the structure without it, and the last frame is the solve of the last value.
 */
import { test, expect } from './fixtures';

test.describe('@slow explore live', () => {
  test('a dragged load slider keeps the diagram drawn and ends on a fresh solve', async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => { try { localStorage.setItem('liveCalc', 'false'); } catch { /* private mode */ } });
    await page.goto('/app/basic?e2e=1');
    await page.waitForFunction(() => !!window.__stabileoActions, null, { timeout: 60_000 });
    await page.evaluate(() => window.__stabileoActions.loadExample('portal-frame'));
    await page.evaluate(() => window.__stabileoActions.solve());
    await page.getByTestId('rb-cmd-momentY').click();
    const frame = () => page.evaluate(() => window.__stabileo.screenFrame());
    await expect.poll(async () => (await frame()).diagram).toBe('moment');

    await page.getByTestId('rb-cmd-advanced').click();
    await page.locator('button.adv-btn', { hasText: /Explore|Explorar/ }).first().click();
    const panel = page.getByTestId('whatif-panel');
    await expect(panel).toBeVisible();
    await expect.poll(async () => (await frame()).drawn).toBe(true);
    const before = (await frame()).maxMoment!;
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
    expect(last.maxMoment!).toBeGreaterThan(before);
  });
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

test('@slow known wrong result: #1927 — held stress-map strokes and value labels fade together', async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions);
  await page.evaluate(() => window.__stabileoActions.loadExample('cantilever-point'));
  await page.evaluate(() => window.__stabileoActions.setLiveCalc(true));
  await page.evaluate(() => window.__stabileoActions.solve());
  await page.getByTestId('rb-cmd-stress').click();
  await page.getByRole('combobox').filter({ has: page.locator('option[value="sigmaMax"]') }).selectOption('sigmaMax');
  await expect.poll(() => page.evaluate(() => window.__stabileo.diagramType())).toBe('colorMap');
  const samples = await page.evaluate(async () => {
    const proto = CanvasRenderingContext2D.prototype;
    const stroke = proto.stroke, fillText = proto.fillText;
    const strokes: number[] = [], labels: number[] = [], values: string[] = [];
    proto.stroke = function(...args: [] | [Path2D]) { if (this.lineWidth === 3.5) strokes.push(this.globalAlpha); Reflect.apply(stroke, this, args); };
    proto.fillText = function(...args) {
      if (this.fillStyle === '#e8eef4') { labels.push(this.globalAlpha); values.push(args[0]); }
      fillText.apply(this, args);
    };
    const schedule = window.setTimeout.bind(window);
    window.setTimeout = ((handler, delay, ...args) => schedule(handler, delay === 120 ? 2000 : delay, ...args)) as typeof window.setTimeout;
    try {
      window.__stabileoActions.updateSection(1, { iy: 0.000196 });
      const start = performance.now();
      while (performance.now() - start < 400) await new Promise(requestAnimationFrame);
      const reference = document.createElement('canvas').getContext('2d')!;
      reference.globalAlpha = 0.45;
      return { held: window.__stabileo.screenFrame().held, strokes, labels, values, expected: reference.globalAlpha };
    } finally {
      window.setTimeout = schedule;
      proto.stroke = stroke; proto.fillText = fillText;
    }
  });
  expect(samples.held).toBe(true);
  expect([...new Set(samples.strokes)], JSON.stringify(samples.labels)).toContain(samples.expected);
  const stress = 15 * 3 * (0.3 / 2) / 0.000098 / 1000;
  const label = samples.values.at(-1)!;
  expect(label).toMatch(/MPa$/);
  const shown = label.split(' ')[0]!.replace(',', '.');
  expect(Number(shown)).toBe(Number(stress.toFixed(shown.split('.')[1]?.length ?? 0)));
  expect(samples.labels.length).toBeGreaterThan(0);
  expect(samples.labels.at(-1)).toBe(samples.expected);
});

test('@slow known wrong result: #1927 — the point probe reads the moment on the held canvas', async ({ page }) => {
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
  expect(await moment()).toBe(45);
  await expect.poll(async () => {
    await page.clock.runFor(64);
    return page.evaluate(() => window.__stabileo.screenFrame().held);
  }).toBe(false);
  expect(await moment()).toBe(90);
});

test('@slow known wrong result: #1927 — both envelope branches are labelled on hover and click', async ({ page }) => {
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
  await page.getByTestId('cfg-units').selectOption('MKS');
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

test('@slow known wrong result: #1927 — node hover uses the drawn XZ coordinates and the support reaction at that node', async ({ page }) => {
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
  await page.getByRole('button', { name: 'Advanced', exact: true }).click();
  await page.getByTestId('adv-stress').click();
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
