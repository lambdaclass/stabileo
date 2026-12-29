import { expectFrame } from './research-ferrari-frame';
import { expect, test } from '@playwright/test';
import plateReplay from '../../research/benchmarks/navier-plate/results/stabileo_results.json' with { type: 'json' };
import ferrariReplay from '../../research/stability/ferrari-sigmund-2025/results/stabileo_results.json' with { type: 'json' };
import archReplay from '../../research/benchmarks/dadeppo-arch-1975/results/stabileo_results.json' with { type: 'json' };
import arch from '../../engine/tests/benchmarks/dadeppo_arch.json' with { type: 'json' };

test('@smoke stopping a moment change preserves the displayed replay', async ({ page }) => {
  await page.addInitScript(() => { window.Worker = class { postMessage() {} terminate() {} } as unknown as typeof Worker; });
  await page.goto('/en/research/stability/ferrari-sigmund-2025/');
  const select = page.getByTestId('ferrari-sign');
  const original = await select.inputValue();
  const displayed = await select.locator('option:checked').innerText();
  await select.selectOption({ index: 1 });
  await expect(page.getByTestId('ferrari-source')).toContainText(displayed);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(select).toHaveValue(original);
  await expect(page.getByTestId('ferrari-source')).toContainText('Precomputed replay');
});

test('@smoke stopping a portal update restores its model', async ({ page }) => {
  await page.route(/dedaliano_engine_bg[^/]*\.wasm/, () => {});
  await page.goto('/en/research/benchmarks/plastic-collapse/');
  const height = page.getByTestId('height');
  const original = await height.inputValue();
  const description = await page.getByTestId('model').innerText();
  await height.fill('4');
  await expect(page.getByTestId('model')).not.toHaveText(description);
  await expect(page.getByTestId('model')).toContainText('4 m');
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(height).toHaveValue(original);
  await expect(page.getByTestId('model')).toHaveText(description);
});

test('@smoke mesh links respect the running Mattiasson mesh', async ({ page }) => {
  await page.route(/dedaliano_engine_bg[^/]*\.wasm/, () => {});
  await page.goto('/en/research/benchmarks/mattiasson-elastica/');
  const mesh = page.locator('.benchmark-pane select');
  await expect(mesh).toBeDisabled();
  await expect(page.locator('.rs-xlink').filter({ hasText: '64' })).toBeDisabled();
  await expect(mesh).toHaveValue('16');
});

test('@smoke an interrupted custom plate has no measured field', async ({ page }) => {
  await page.addInitScript(() => {
    window.Worker = class {
      postMessage() {}
      terminate() { document.documentElement.dataset.plateTerminated = 'true'; }
    } as unknown as typeof Worker;
  });
  await page.goto('/en/research/benchmarks/navier-plate/');
  await page.getByTestId('navier-n').selectOption('8');
  await expect(page.getByTestId('navier-results')).toBeHidden();
  await expect(page.getByTestId('navier-plate-centre')).toHaveText('…');
  await expect(page.locator('.navier .sfv-canvas')).toHaveCount(0);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-plate-terminated', 'true');
  await expect(page.getByTestId('navier-source')).toContainText(/stop|interrupt/i);
});

test('@smoke the Fairclough paper row sends a live request', async ({ page }) => {
  await page.addInitScript(() => {
    window.Worker = class {
      postMessage(request: { unitWeight: number }) {
        const data = document.documentElement.dataset;
        data.layoutRequests = JSON.stringify([...JSON.parse(data.layoutRequests ?? '[]'), request.unitWeight]);
      }
      terminate() {}
    } as unknown as typeof Worker;
  });
  await page.goto('/en/research/optimisation/fairclough-2026/');
  const requests = () => page.evaluate(() => JSON.parse(document.documentElement.dataset.layoutRequests ?? '[]') as number[]);
  const before = await requests();
  await page.locator('.rs-xlink').filter({ hasText: '1.65' }).click();
  await expect.poll(requests).toEqual([...before, 1.65]);
});

test('@smoke thin plate warns when the predicted displacement exceeds its thickness', async ({ page }) => {
  await page.goto('/en/research/benchmarks/navier-plate/');
  await page.getByTestId('navier-t').selectOption('0.02');
  await expect(page.getByTestId('navier-small-deflection')).toContainText(/thickness/i);
  await page.getByTestId('navier-t').selectOption('0.1');
  await expect(page.getByTestId('navier-small-deflection')).toHaveCount(0);
});

test('@smoke a built shell mesh reports initialization failure and offers retry', async ({ page }) => {
  await page.route(/dedaliano_engine_bg[^/]*\.wasm/, route => route.abort());
  await page.goto('/en/research/benchmarks/shell-obstacle-course/');
  await page.getByTestId('try-roof-20').click();
  await expect(page.getByTestId('selected-result')).toContainText(/fail|error/i);
  await expect(page.getByTestId('retry-mesh')).toBeEnabled();
});

for (const elements of [20, 80] as const) {
  test(`@smoke matching the ${elements}-element arch peak alone cannot certify the descending branch`, async ({ page }) => {
    const { loadFactor, uOverR, vOverR, rotation } = archReplay.convergence.meshes.find(mesh => mesh.elements === elements)!;
    const maxSteps = elements === 80 ? arch.input.maxSteps / 2 : arch.input.maxSteps;
    const displacements = Array.from({ length: elements + 1 }, (_, nodeId) => ({ nodeId, ux: 0, uz: 0, ry: 0 }));
    const peakStep = 52;
    const crown = { uOverR, vOverR, rotation };
    await page.addInitScript(data => {
      window.Worker = class {
        onmessage?: (event: { data: unknown }) => void;
        postMessage() {
          const end = document.documentElement.dataset.shallowDescent ? 0.99 : 0.9;
          const drop = 1 / data.peakStep ** 2;
          const steps = Array.from({ length: data.maxSteps }, (_, i) => {
            const step = i + 1;
            const distance = step - data.peakStep;
            const fraction = distance <= 0 ? 1 - (distance / data.peakStep) ** 2
              : 1 - drop - (1 - end - drop) * (distance - 1) / (data.maxSteps - data.peakStep - 1);
            return { step, converged: true, loadFactor: data.loadFactor * fraction };
          });
          for (const step of [20, 60, data.maxSteps]) {
            const frame = { step, loadFactor: steps[step - 1].loadFactor, displacements: data.displacements };
            this.onmessage?.({ data: { frame, steps } });
          }
          this.onmessage?.({ data: { limit: { loadFactor: data.loadFactor, peakStep: data.peakStep, offset: 0, crown: data.crown }, done: true } });
        }
        terminate() {}
      } as unknown as typeof Worker;
    }, { displacements, maxSteps, loadFactor, peakStep, crown });
    await page.goto('/en/research/benchmarks/dadeppo-arch-1975/');
    const controls = page.locator('.controls');
    await controls.locator('select').first().selectOption(String(elements));
    await expect(controls.locator('option[value="400"]')).toContainText(String(maxSteps));
    await controls.locator('button').first().click();
    await expect(page.getByTestId('arch-verdict')).toContainText('descending branch reached');
    await page.evaluate(() => { document.documentElement.dataset.shallowDescent = 'true'; });
    await controls.locator('button').first().click();
    await expect(page.getByTestId('arch-verdict')).toHaveText('Outside tolerance');
    await page.getByRole('button', { name: 'Inspect the arch near its peak (step 60)' }).click();
    await expect(page.locator('.arch-app .slider input[type="range"]').first()).toHaveValue('1');
  });
}

test('@smoke a shell retry recovers after the WASM download becomes available', async ({ page }) => {
  const binary = /dedaliano_engine_bg[^/]*\.wasm/;
  await page.route(binary, route => route.abort());
  await page.goto('/en/research/benchmarks/shell-obstacle-course/');
  await page.getByTestId('try-roof-20').click();
  const retry = page.getByTestId('retry-mesh');
  await expect(retry).toBeVisible();
  await page.unroute(binary);
  await retry.click();
  await expect(retry).toHaveCount(0);
  await expect(page.getByTestId('selected-result')).toContainText(/pass/i);
});

test('@smoke discarded plate rows cannot enter the next run', async ({ page }) => {
  await page.addInitScript(() => {
    window.Worker = class {
      onmessage?: (event: {data: unknown}) => void;
      postMessage() {
        const data = document.documentElement.dataset;
        const id = Number(data.plateWorkers ?? 0) + 1;
        data.plateWorkers = String(id);
        window.addEventListener(`deliver-plate-${id}`, e => this.onmessage?.({ data: { row: (e as CustomEvent).detail, index: 0 } }), { once: true });
      }
      terminate() {}
    } as unknown as typeof Worker;
  });
  await page.goto('/en/research/benchmarks/navier-plate/');
  const run = page.getByRole('button', { name: 'Recompute live' });
  await run.click();
  await page.getByRole('button', { name: 'Restart' }).click();
  await expect(page.getByTestId('navier-results').locator('tbody tr')).toHaveCount(6);
  await run.click();
  const deliver = (id: number) => page.evaluate(({ id, row }) => window.dispatchEvent(new CustomEvent(`deliver-plate-${id}`, { detail: row })), { id, row: plateReplay.rows[0] });
  await deliver(1);
  const rows = page.getByTestId('navier-results').locator('tbody tr');
  await expect(rows).toHaveCount(0);
  await deliver(2);
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(plateReplay.rows[0].family);
});

test('@smoke a failed portal variant has no result or evidence link', async ({ page }) => {
  await page.route(/dedaliano_engine_bg[^/]*\.wasm/, route => route.abort());
  await page.goto('/en/research/benchmarks/plastic-collapse/');
  await page.getByTestId('ratio').fill('4');
  await expect(page.getByTestId('source')).toHaveText('The solve did not finish');
  await expect(page.getByRole('alert')).toContainText('The solve did not finish');
  await expect(page.locator('.rs-verify dd').first()).toHaveText('Unavailable (0 of 0)');
  await expect(page.locator('.rs-verify dd').first().getByRole('link')).toHaveCount(0);
});

test('@smoke a tied portal checks either compatible hinge pattern', async ({ page }) => {
  await page.goto('/en/research/benchmarks/plastic-collapse/');
  await page.getByTestId('ratio').fill('3');
  await expect(page.getByTestId('governs')).toContainText('either compatible pattern');
  await expect(page.getByTestId('check').filter({ hasText: 'either compatible pattern' })).toHaveAttribute('data-passed', 'true');
});

test('@smoke an interrupted refined Lee solve exposes an undetermined peak', async ({ page }) => {
  await page.addInitScript(() => {
    window.Worker = class {
      onmessage?: (message: {data: unknown}) => void;
      postMessage() { this.onmessage?.({data: {error: 'solveError'}}); }
      terminate() {}
    } as unknown as typeof Worker;
  });
  await page.goto('/en/research/benchmarks/lee-frame-1968/');
  await page.locator('.controls select').selectOption('4');
  await page.locator('.controls button').first().click();
  await expect(page.getByTestId('lee-limit')).toHaveText('Unavailable');
  await expect(page.locator('.rs-verify dd').first().getByRole('link')).toHaveAttribute('href', /lee-frame-1968\/VALIDATION\.json$/);
});

test('@smoke restarting the cable replay clears a live failure', async ({ page }) => {
  await page.addInitScript(() => {
    window.Worker = class {
      onerror?: () => void;
      postMessage() { this.onerror?.(); }
      terminate() {}
    } as unknown as typeof Worker;
  });
  await page.goto('/en/research/optimisation/fairclough-2026/');
  await page.locator('.rs-xlink').filter({ hasText: '1.65' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: 'Restart replay', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('@smoke a pending portal has no governing result for the requested ratio', async ({ page }) => {
  await page.route(/dedaliano_engine_bg[^/]*\.wasm/, () => {});
  await page.goto('/en/research/benchmarks/plastic-collapse/');
  await page.getByTestId('ratio').fill('4');
  await expect(page.getByTestId('governs')).toBeHidden();
  await expect(page.getByTestId('collapse-factor')).toBeHidden();
  await expect(page.getByTestId('check')).toHaveCount(0);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.getByTestId('collapse-factor')).toBeVisible();
});

async function selectOppositeMoment(page: import('@playwright/test').Page, withFrame = false) {
  await page.addInitScript(frame => {
    window.Worker = class {
      onmessage?: (event: { data: unknown }) => void;
      postMessage(model: { loads: { data: { my: number } }[] }) {
        document.documentElement.dataset.ferrariMoment = String(model.loads[0].data.my);
        this.onmessage?.({ data: { kind: 'buckling', lambda: 1 } });
        if (frame) this.onmessage?.({ data: { kind: 'frame', frame } });
      }
      terminate() {}
    } as unknown as typeof Worker;
  }, withFrame ? ferrariReplay.frames[1] : null);
  await page.goto('/en/research/stability/ferrari-sigmund-2025/');
  const moments = page.getByTestId('ferrari-sign');
  const replayMoment = await moments.locator('option:checked').innerText();
  await expect(page.getByTestId('ferrari-model')).toContainText(replayMoment);
  await moments.selectOption({ index: 1 });
  const opposite = await moments.locator('option:checked').innerText();
  expect(opposite).not.toBe(replayMoment);
  expect(Number(await page.locator('html').getAttribute('data-ferrari-moment'))).toBe(Number(await moments.inputValue()));
  await expect(page.getByTestId('ferrari-source')).toContainText(opposite);
  await expect(page.getByTestId('ferrari-model')).toContainText(opposite);
  return replayMoment;
}

test('@smoke the Ferrari article uses the signed moment of the displayed live path', async ({ page }) => {
  await selectOppositeMoment(page);
});

for (const withFrame of [false, true]) {
  test(`@smoke stopping after buckling restores the completed path (streamed frame: ${withFrame})`, async ({ page }) => {
    const replayMoment = await selectOppositeMoment(page, withFrame);
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(page.getByTestId('ferrari-source')).toContainText(replayMoment);
    await expect(page.getByTestId('ferrari-source')).toContainText('Precomputed replay');
    await expect(page.getByTestId('ferrari-model')).toContainText(replayMoment);
    const output = page.getByTestId('ferrari-experiment');
    const step = Number(await output.getByRole('slider').inputValue());
    await expect(output.getByRole('slider')).toHaveAttribute('max', String(ferrariReplay.frames.length - 1));
    await expect(page.getByTestId('ferrari-buckling')).toHaveText('λ₁ = ' + new Intl.NumberFormat('en', { maximumFractionDigits: 6 }).format(ferrariReplay.lambda));
    await expectFrame(page, ferrariReplay.frames[step].displacement);
  });
}

for (const preset of [0, 1]) {
  test(`@smoke Ferrari refuses an empty live path for preset ${preset}`, async ({ page }) => {
    await page.addInitScript(() => {
      window.Worker = class {
        onmessage?: (event: { data: { kind: string; lambda?: number } }) => void;
        postMessage() {
          this.onmessage?.({ data: { kind: 'buckling', lambda: 1 } });
          this.onmessage?.({ data: { kind: 'done' } });
        }
        terminate() {}
      } as unknown as typeof Worker;
    });
    await page.goto('/en/research/stability/ferrari-sigmund-2025/');
    if (preset) await page.getByTestId('ferrari-sign').selectOption({ index: preset });
    else await page.getByRole('button', { name: 'Recompute live', exact: true }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByTestId('ferrari-source')).toContainText('Precomputed replay');
  });
}

test('@smoke a failed custom portal solve clears the pending state', async ({ page }) => {
  await page.route(/dedaliano_engine_bg[^/]*\.wasm/, route => route.abort());
  await page.goto('/en/research/benchmarks/plastic-collapse/');
  await page.getByTestId('height').fill('4');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByText('No precomputed run available', { exact: true })).toHaveCount(0);
});

test('@smoke Fairclough withholds the previous comparison while solving and after rejecting a layout', async ({ page }) => {
  await page.addInitScript(() => {
    window.Worker = class {
      onmessage?: (message: {data: unknown}) => void;
      postMessage() { window.addEventListener('invalid-layout', () => this.onmessage?.({data: {layout: {volume: -1}}}), {once: true}); }
      terminate() {}
    } as unknown as typeof Worker;
  });
  await page.goto('/en/research/optimisation/fairclough-2026/');
  const comparison = page.locator('.experiment table');
  await expect(comparison).toBeVisible();
  await page.locator('.rs-xlink').filter({hasText: '1.65'}).click();
  await expect(comparison).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event('invalid-layout')));
  await expect(page.getByRole('alert')).toContainText('validation');
  await expect(comparison).toHaveCount(0);
  await page.getByRole('button', {name: 'Restart replay', exact: true}).click();
  await expect(comparison).toBeVisible();
});

test('@smoke a pending height change never draws the old portal', async ({ page }) => {
  await page.route(/dedaliano_engine_bg[^/]*\.wasm/, () => {});
  await page.route('**/viewer/viewer.js', route => route.fulfill({contentType: 'text/javascript', body:
    'export function mountScalarFieldViewer(el,p){const update=v=>{el.dataset.xy=JSON.stringify(v.xy)};update(p);return {update,destroy(){}}}'}));
  await page.goto('/en/research/benchmarks/plastic-collapse/');
  const viewer = page.locator('.rs-viewer-host');
  await expect(viewer).toHaveAttribute('data-xy', /3/);
  await page.getByTestId('height').fill('4');
  await expect(viewer).toHaveAttribute('data-xy', /4,4,4/);
});

test('@smoke the prerendered copy shows each control at its starting value, not the browser default', async ({ page }) => {
  const html = await (await page.request.get('/en/research/benchmarks/plastic-collapse/')).text();
  const prerender = html.slice(html.indexOf('id="prerender"'));
  expect(prerender).toMatch(/<input[^>]*type="range"[^>]*data-testid="height"[^>]*value="3"|<input[^>]*value="3"[^>]*data-testid="height"/);
  await page.goto('/en/research/benchmarks/plastic-collapse/');
  await expect(page.locator('#prerender')).toHaveCount(0);
  await expect(page.getByTestId('height')).toHaveValue('3');
});
