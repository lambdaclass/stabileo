import { test, expect, type Page } from '@playwright/test';
import { EXERCISE, PARAMETRIC_HANDOUT } from '../src/components/edu/__tests__/fixtures/handout';

declare global {
  interface Window { __stabileo?: { solverReady?: () => boolean } }
}

/**
 * Education, driven the way the two people who use it do.
 *
 * Every defect this suite pins was invisible to unit tests, because each unit
 * involved was correct and only the arrangement was wrong:
 *
 *  - A teacher's exercise link was eaten before anything could read it. The app
 *    rewrote the URL from `pathname + search` while the mode was still being
 *    resolved, so `#edu-ex=` was gone by the time the Education panel mounted.
 *    Nothing threw; the student simply landed on the exercise list.
 *  - The authoring form's default option told a teacher to draw with "the usual
 *    tools" in a mode that mounts no tools at all.
 *  - The three steps of an exercise were stacked in one scroll under a stepper
 *    that did nothing.
 *
 * All three are integration properties of the shell, so they are checked here
 * rather than by reading source.
 */

const EDU_URL = '/app/education';

/** The same encoding `toShareLink` uses, so the spec exercises the real reader. */
function shareLink(): string {
  const json = JSON.stringify(EXERCISE, null, 2);
  const b64 = Buffer.from(json, 'utf8').toString('base64');
  return `${EDU_URL}#edu-ex=${b64}`;
}

/**
 * Boot Education and wait for the SOLVER, not only for the panel.
 *
 * Every answer in this mode is marked against the solve — including the drawn
 * diagram, which is compared with the real one sampled from it. A spec that
 * types an answer as soon as the panel appears is racing the engine, and gets
 * a verdict of "not checked" that looks exactly like a broken feature.
 */
/** Open an exercise from the list and wait for it to be gradeable. */
async function openExercise(page: Page, nth = 0) {
  await page.locator('.exercise-card').nth(nth).click();
  // The first statics exercise varies per student; legajo 45 draws the 8 m beam under 5 kN/m these specs mark against.
  await page.getByTestId('edu-legajo').fill('45');
  await page.getByTestId('edu-legajo-start').click();
  await expect(page.locator('.exercise-view')).toHaveAttribute('data-solved', 'yes', { timeout: 30_000 });
}

async function bootEducation(page: Page, url = EDU_URL) {
  await page.addInitScript(() => {
    try {
      localStorage.clear(); localStorage.setItem('stabileo-start-card', 'off'); localStorage.setItem('stabileo-panel-side', 'right'); localStorage.setItem('stabileo-panel-open', 'closed');
      localStorage.setItem('stabileo-lang', 'en');
      localStorage.setItem('stabileo-lang-manual', '1');
    } catch { /* private mode */ }
  });
  const [path, hash] = url.split('#');
  await page.goto(`${path}${path.includes('?') ? '&' : '?'}e2e=1${hash ? '#' + hash : ''}`);
  await expect(page.locator('.edu-panel')).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => window.__stabileo?.solverReady?.() === true, null, { timeout: 45_000 });
  /*
   * And for the exercise's own model to be in the store.
   *
   * Opening an exercise clears the model, rebuilds it and solves it, and the
   * view is keyed on the exercise — so anything typed while that is still in
   * flight is discarded by the remount, and the spec sees empty fields it
   * swears it filled. The status bar reports the built model, which is the
   * first honest sign that the sequence is over.
   */
  if (hash) {
    await expect(page.locator('.exercise-view')).toHaveAttribute('data-solved', 'yes', { timeout: 30_000 });
  }
}

test.describe('@smoke Education — a handed-out exercise', () => {
  test('known wrong result: #1927 — a pending handout title shows its parameter range', async ({ page }) => {
    await page.goto(EDU_URL + '?e2e=1#edu-ex=' + Buffer.from(JSON.stringify(PARAMETRIC_HANDOUT)).toString('base64'));
    await expect(page.getByTestId('edu-variant-gate')).toBeVisible();
    await expect(page.getByTestId('edu-handout-title')).toHaveText('Span 3–5 m');
    await page.getByTestId('edu-legajo').fill('45');
    await page.getByTestId('edu-legajo-start').click();
    await expect(page.locator('.exercise-view')).toHaveAttribute('data-solved', 'yes');
    await expect(page.getByTestId('edu-handout-title')).toHaveText(/^Span [3-5] m$/);
  });

  test('a link opens the exercise it carries, not the exercise list', async ({ page }) => {
    await bootEducation(page, shareLink());

    // The exercise itself, not the catalogue it was filed into.
    await expect(page.locator('.exercise-view')).toBeVisible();
    await expect(page.getByTestId('edu-handout-title')).toHaveText('E2E cantilever');
    await expect(page.locator('.exercise-card')).toHaveCount(0);
  });

  test('the window drops the exits a student was not sent to', async ({ page }) => {
    await bootEducation(page, shareLink());

    // No mode switcher, no tab strip, no "+" for a new project.
    await expect(page.locator('.mode-toggle')).toHaveCount(0);
    await expect(page.getByTestId('tab-switcher')).toHaveCount(0);
  });

  test('one step at a time, and the stepper moves between them', async ({ page }) => {
    await bootEducation(page, shareLink());

    await expect(page.locator('.step-section')).toHaveCount(1);
    // Uppercase is a CSS transform; the DOM text is the sentence itself.
    await expect(page.locator('.step-title')).toContainText(/Support reactions/i);

    await page.getByTestId('edu-step-values').click();
    await expect(page.locator('.step-section')).toHaveCount(1);
    await expect(page.locator('.step-title')).toContainText('Characteristic values');
  });

  test('a student hands in a code the teacher can open', async ({ page }) => {
    await bootEducation(page, shareLink());

    // Answer the reaction the exercise asks for. 10 kN up, 40 kN·m at the base.
    const fields = page.locator('.dof-input input');
    await fields.nth(0).fill('10');
    await fields.nth(1).fill('-40');
    await page.locator('.verify-btn').first().click();

    await page.getByTestId('edu-step-handin').click();

    await page.locator('.handin-name input').fill('E2E student');
    await page.getByTestId('edu-handin-code').click();
    const code = await page.locator('.handin-code').inputValue();
    expect(code.length, 'a code was produced').toBeGreaterThan(50);

    // A different session — the teacher's — reads it.
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('stabileo-start-card', 'off'); localStorage.setItem('stabileo-panel-side', 'right'); localStorage.setItem('stabileo-panel-open', 'closed'); });
    await page.goto(EDU_URL);
    await expect(page.locator('.edu-panel')).toBeVisible();
    await page.locator('.submit-code').fill(code);
    await page.getByTestId('edu-open-code').click();

    const review = page.locator('.review');
    await expect(review).toBeVisible();
    await expect(review).toContainText('E2E student');
    await expect(review).toContainText('E2E cantilever');
    // Question / answer / outcome for every field that was asked for.
    await expect(review.locator('tbody tr')).toHaveCount(3);
  });
});

test.describe('@smoke Education — drawing the diagram', () => {
  test('the built-in beam asks for the diagram to be drawn, and marks it', async ({ page }) => {
    await bootEducation(page);
    await openExercise(page);
    await page.getByTestId('edu-step-diagrams').click();

    // Shear and moment, each with its own strip and its own spans.
    await expect(page.locator('.ds-plot')).toHaveCount(2);
    await expect(page.locator('.ds-span')).toHaveCount(2);

    // Draw the shear: +qL/2 to −qL/2, straight. q = 5 kN/m over 8 m.
    const values = page.locator('.ds-val');
    await values.nth(0).fill('20');
    await values.nth(1).fill('-20');
    await page.locator('.ds-pw', { hasText: /^lin$/ }).first().click();
    await page.locator('.verify-btn', { hasText: /Verify the drawing/i }).click();

    const verdict = page.locator('.sketch-verdict').first();
    await expect(verdict.locator('.sv-ok')).toHaveCount(2);
  });

  test('a right picture with the wrong power named is told which one', async ({ page }) => {
    await bootEducation(page);
    await openExercise(page);
    await page.getByTestId('edu-step-diagrams').click();

    await page.locator('.verify-btn', { hasText: /Verify the drawing/i }).click();
    const notes = page.locator('.sketch-notes');
    await expect(notes.nth(0), 'the shear').toHaveText(/^\s*Span 1: you chose zero, but it is linear\.\s*$/i);
    await expect(notes.nth(1), 'the moment').toHaveText(/^\s*Span 1: you chose zero, but it is quadratic\.\s*$/i);
  });
});

test.describe('@smoke Education — the whole flow', () => {
  test('the first statics exercise can be finished, and shows what the teacher gets', async ({ page }) => {
    await bootEducation(page);
    await openExercise(page);

    // ── Step 1 · reactions. q = 5 kN/m over 8 m → 20 kN each support.
    const dofs = page.locator('.dof-input input');
    await dofs.nth(0).fill('0');
    await dofs.nth(1).fill('20');
    await dofs.nth(2).fill('20');
    await page.locator('.radio-option', { hasText: /Statically determinate/i }).first().click();
    await page.locator('.verify-btn').first().click();
    await expect(page.getByTestId('edu-step-reactions')).toHaveClass(/done/);

    // ── Step 2 · the shapes, the drawings, and the two values.
    await page.getByTestId('edu-step-diagrams').click();
    for (const [i, want] of [[0, 'Zero'], [1, 'Linear'], [2, 'Quadratic']] as const) {
      await page.locator('.shape-row').nth(i)
        // Not anchored: the label carries the radio and its whitespace too.
        .locator('label.radio-option', { hasText: new RegExp(want, 'i') }).first().click();
    }
    await page.locator('.verify-btn', { hasText: /Verify shapes/i }).click();

    // Shear: +20 to −20, straight.
    const shear = page.locator('.ds').nth(0);
    await shear.locator('.ds-val').nth(0).fill('20');
    await shear.locator('.ds-val').nth(1).fill('-20');
    await shear.locator('.ds-pw', { hasText: /^lin$/ }).click();

    // Moment: an ordinate at midspan, −40 there, both halves quadratic with
    // their flat end at the peak — where the shear crosses zero.
    const moment = page.locator('.ds').nth(1);
    await moment.locator('.ds-add').click();
    await moment.locator('.ds-val').nth(1).fill('40');
    const spans = moment.locator('.ds-span');
    await spans.nth(0).locator('.ds-pw', { hasText: '²' }).click();
    await spans.nth(1).locator('.ds-pw', { hasText: '²' }).click();
    await spans.nth(0).locator('.ds-vertex .ds-pw').nth(1).click();
    await spans.nth(1).locator('.ds-vertex .ds-pw').nth(0).click();

    await page.locator('.verify-btn', { hasText: /Verify the drawing/i }).click();
    await expect(page.locator('.sketch-verdict .sv-bad')).toHaveCount(0);

    const numeric = page.locator('.diagram-questions input');
    await numeric.nth(0).fill('20');
    await numeric.nth(1).fill('40');
    await page.locator('.verify-btn', { hasText: /Verify diagrams/i }).click();
    await expect(page.getByTestId('edu-step-diagrams')).toHaveClass(/done/);

    // ── Step 3 · the characteristic values.
    await page.getByTestId('edu-step-values').click();
    const chars = page.locator('.char-input input');
    await chars.nth(0).fill('40');
    await chars.nth(1).fill('20');
    await page.locator('.verify-btn').last().click();
    await expect(page.getByTestId('edu-step-values')).toHaveClass(/done/);
    await expect(page.locator('.success-banner')).toBeVisible();

    // ── And what the teacher will see, from the student's own screen.
    await page.getByTestId('edu-step-handin').click();
    await page.getByTestId('edu-feedback-preview').click();
    const feedback = page.locator('.handin-feedback');
    await expect(feedback).toBeVisible();
    await expect(feedback.locator('.score')).toContainText(/13 \/ 13/);
  });
});

test.describe('@smoke Education — free bodies and handing in', () => {
  test('grades independently balanced end actions and rejects a reversed end moment', async ({ page }) => {
    const exercise = {
      ...EXERCISE.exercise,
      model: { ...EXERCISE.exercise.model, nodes: [[0, 0], [0, 2], [4, 2]], elements: [[0, 1], [1, 2]], nodalLoads: [{ node: 2, fy: -10 }] },
    };
    const encoded = Buffer.from(JSON.stringify({ ...EXERCISE, exercise })).toString('base64');
    await bootEducation(page, `${EDU_URL}#edu-ex=${encoded}`);
    await expect(page.locator('.exercise-view')).toHaveAttribute('data-solved', 'yes');
    await page.getByTestId('edu-step-freeBody').click();
    const tab = page.getByTestId('edu-fb-bar-1');
    await tab.click();
    const values = { 'i-Fx': 0, 'i-Fy': 10, 'i-M': -4 * 10, 'j-Fx': 0, 'j-Fy': -10, 'j-M': 0 };
    for (const [field, value] of Object.entries(values)) await page.getByTestId('edu-fb-1-' + field).fill(String(value));
    await page.getByTestId('edu-fb-verify').click();
    await expect(tab).toHaveClass(/done/);
    await page.getByTestId('edu-fb-1-i-M').fill(String(-values['i-M']));
    await page.getByTestId('edu-fb-verify').click();
    await expect(page.locator('.verif-incorrect input')).toHaveAttribute('data-testid', 'edu-fb-1-i-M');
    await expect(tab).not.toHaveClass(/done/);
    await page.getByTestId('edu-fb-1-i-M').fill(String(values['i-M']));
    await page.getByTestId('edu-fb-verify').click();
    await expect(tab).toHaveClass(/done/);
    await page.evaluate(() => window.__stabileoActions.solve());
    await expect(tab).not.toHaveClass(/done/);
  });

  for (const change of ['reveal', 'new solve'] as const) {
    test('Free-body hints expire after ' + change, async ({ page }) => {
      await bootEducation(page);
      await page.locator('.exercise-card', { hasText: /portal frame/i }).first().click();
      await page.getByTestId('edu-practice').click();
      await expect(page.locator('.exercise-view')).toHaveAttribute('data-solved', 'yes');
      await page.getByTestId('edu-step-freeBody').click();
      for (const end of ['i', 'j']) for (const dof of ['Fx', 'Fy', 'M']) await page.getByTestId(`edu-fb-0-${end}-${dof}`).fill('0');
      await page.getByTestId('edu-fb-verify').click();
      await expect(page.locator('.fb .hint').first()).toContainText(/Bar 1/);
      if (change === 'reveal') await page.locator('.fb .reveal-btn').first().click();
      else await page.evaluate(async () => {
        window.__stabileoActions.updateLoad(1, { fx: 1, fz: 0 });
        await window.__stabileoActions.solve();
      });
      await expect(page.locator('.fb .hint')).toHaveCount(0);
    });
  }

  test('the list reads ranges, a frame asks for each bar on its own, and handing in is the last step', async ({ page }) => {
    await bootEducation(page);
    const statements = await page.locator('.exercise-desc').allTextContents();
    expect(statements.filter((d) => /\{[A-Za-z]/.test(d)), 'no statement shows a raw parameter').toEqual([]);
    await expect(page.locator('.exercise-desc').first()).toContainText(/\d–\d/);

    await page.locator('.exercise-card', { hasText: /portal frame/i }).first().click();
    await page.getByTestId('edu-practice').click();
    await expect(page.locator('.exercise-view')).toHaveAttribute('data-solved', 'yes', { timeout: 30_000 });
    await expect(page.locator('.progress-step')).toHaveCount(5);
    await expect(page.getByTestId('edu-handin')).toHaveCount(0);

    await page.getByTestId('edu-step-freeBody').click();
    await expect(page.locator('.step-title')).toContainText(/Step 2 — Free-body/i);
    await expect(page.locator('.fb-tab')).toHaveCount(3);
    await expect(page.getByTestId('edu-fb-drawing')).toBeVisible();

    for (const end of ['i', 'j']) for (const dof of ['Fx', 'Fy', 'M']) await page.getByTestId(`edu-fb-0-${end}-${dof}`).fill('0');
    await page.getByTestId('edu-fb-verify').click();
    await expect(page.locator('.fb .hint').first()).toContainText(/Bar 1/);
    const reveals = page.locator('.fb .reveal-btn');
    await expect(reveals.first()).toBeVisible();
    while (await reveals.count()) await reveals.first().click();
    await expect(page.getByTestId('edu-fb-bar-0'), 'the engine agrees with every value it revealed').toHaveClass(/done/);

    await page.getByTestId('edu-step-handin').click();
    await expect(page.getByTestId('edu-handin')).toBeVisible();
    await expect(page.locator('.step-section')).toHaveCount(0);
  });
});

test.describe('@smoke Education — the teacher decides about revealing', () => {
  test('an exercise with reveal off never offers the answer', async ({ page }) => {
    const locked = {
      ...EXERCISE,
      exercise: { ...EXERCISE.exercise, id: 'e2e-locked', allowReveal: false },
    };
    const b64 = Buffer.from(JSON.stringify(locked, null, 2), 'utf8').toString('base64');
    await bootEducation(page, `${EDU_URL}#edu-ex=${b64}`);

    // Get it wrong on purpose: that is when the reveal appears in practice.
    const fields = page.locator('.dof-input input');
    await fields.nth(0).fill('123');
    await fields.nth(1).fill('456');
    await page.locator('.verify-btn').first().click();

    await expect(page.locator('.verif-incorrect').first()).toBeVisible();
    await expect(page.locator('.reveal-btn'), 'no way to ask for the answer').toHaveCount(0);
  });

  test('the same exercise with reveal on does offer it', async ({ page }) => {
    await bootEducation(page, shareLink());
    const fields = page.locator('.dof-input input');
    await fields.nth(0).fill('123');
    await fields.nth(1).fill('456');
    await page.locator('.verify-btn').first().click();

    await expect(page.locator('.reveal-btn').first()).toBeVisible();
  });
});

test.describe('@smoke Education — authoring', () => {
  test('the drawing tools exist in the mode that tells you to draw', async ({ page }) => {
    await bootEducation(page);
    await page.locator('.edu-author-btn').click();

    // The bar, and the four tools an exercise author needs.
    await expect(page.locator('.floating-tools')).toBeVisible();
    // "Member", not "Element": Basic renamed the bar throughout, and the
    // authoring bar is the same component under the same keys.
    for (const tool of ['Node', 'Member', 'Support', 'Load']) {
      await expect(page.locator('.ft-btn', { hasText: tool })).toBeVisible();
    }
  });

  test('asking for a drawn diagram is one control, beside naming its shape', async ({ page }) => {
    await bootEducation(page);
    await page.locator('.edu-author-btn').click();
    // The questions only exist once there is a structure to ask about, so the
    // shortest honest path to them is the example loader.
    await page.locator('.src-tab', { hasText: /Example/i }).click();
    await page.locator('.btn-primary', { hasText: /Load/i }).click();

    // Beside the shape question it upgrades, not behind anything.
    await expect(page.getByTestId('author-add-sketch')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('author-add-sketch').click();
    await expect(page.getByTestId('author-sketch-diagram-0')).toBeVisible();

    // And the reveal switch, on by default.
    await expect(page.getByTestId('author-allow-reveal')).toBeChecked();
  });

  test('both ways into a submission are named, and neither is a system widget', async ({ page }) => {
    await bootEducation(page);

    // A native file input renders as an unstyled button labelled "Choose File";
    // the visible controls here must be the app's own, each with its `?`.
    await expect(page.getByTestId('edu-open-submission')).toContainText(/Open a file/i);
    await expect(page.getByTestId('edu-open-code')).toContainText(/Open code/i);
    await expect(page.locator('.submit-row .help-btn')).toHaveCount(2);
    await expect(page.locator('.submit-row input[type=file]')).toHaveCount(0);
  });
});

async function holdEducationSolver(page: Page) {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(/dedaliano_engine_bg[^/]*\.wasm/, async route => {
    await gate;
    await route.continue();
  });
  return release;
}

test('@smoke known wrong result: #1927 — leaving an ordinary library draw protects the new canvas', async ({ page }) => {
  const release = await holdEducationSolver(page);
  await page.addInitScript(spec => {
    localStorage.setItem('stabileo-edu-in-basic', '1');
    localStorage.setItem('stabileo.edu.exercises.v1', JSON.stringify([spec]));
  }, EXERCISE.exercise);
  await page.goto('/app/basic?e2e=1', { waitUntil: 'domcontentloaded' });
  await page.getByTestId('rb-cmd-edu').click();
  await page.locator('.exercise-card-wrap .exercise-card').click();
  await page.getByTestId('rb-cmd-load').click();
  await expect(page.locator('.edu-panel')).toHaveCount(0);
  await page.evaluate(() => window.__stabileoActions.loadExample('two-story-frame'));
  const before = await page.evaluate(() => window.__stabileo.nodeIds());
  expect(before.length).toBeGreaterThan(EXERCISE.exercise.model.nodes.length);
  release();
  await page.waitForFunction(() => window.__stabileo?.solverReady?.());
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await page.evaluate(() => window.__stabileo.nodeIds())).toEqual(before);
});

test('@smoke known wrong result: #1927 — teacher review retries independent marking when the engine becomes ready', async ({ page }) => {
  const release = await holdEducationSolver(page);
  await page.addInitScript(spec => localStorage.setItem('stabileo.edu.exercises.v1', JSON.stringify([spec])), EXERCISE.exercise);
  await page.goto(EDU_URL + '?e2e=1', { waitUntil: 'domcontentloaded' });
  const file = { stabileoSubmission: 1, exerciseId: EXERCISE.exercise.id, exerciseTitle: EXERCISE.exercise.title,
    student: 'Student', submittedAt: '2026-01-01T00:00:00Z', answers: [{ key: 'r:0:Ry', label: 'Ry', answer: '0', outcome: 'correct' }] };
  await page.locator('.submit-code').fill(Buffer.from(JSON.stringify(file)).toString('base64'));
  await page.getByTestId('edu-open-code').click();
  await expect(page.locator('.review').getByRole('status')).toBeVisible();
  await expect(page.locator('.review .score')).toHaveCount(0);
  release();
  await expect(page.getByTestId('review-remarked')).toBeVisible();
  await expect(page.locator('.review .score')).toContainText('0 / 3');
});

test('@smoke known wrong result: #1927 — a failed Other data draw identifies the variant still on screen', async ({ page }) => {
  const { drawVariant } = await import('../src/components/edu/exercise-draw');
  const spec = { ...PARAMETRIC_HANDOUT.exercise, model: { ...PARAMETRIC_HANDOUT.exercise.model, nodes: [[0, 0], ['(L - 3) * 2.5', 0]] } };
  const seeds = Array.from({ length: 100 }, (_, i) => i);
  const seedFor = (length: number) => seeds.find(seed => drawVariant(spec.params, seed).values.L === length)!;
  await page.addInitScript(spec => localStorage.setItem('stabileo.edu.exercises.v1', JSON.stringify([spec])), spec);
  await page.goto(EDU_URL + '?e2e=1');
  await page.locator('.exercise-card-wrap .exercise-card').click();
  const draw = async (testId: string, seed: number) => {
    expect(Number.isInteger(seed)).toBe(true);
    await page.getByTestId(testId).evaluate((button, seed) => {
      const random = Math.random;
      Math.random = () => seed / 2 ** 32;
      try { (button as HTMLElement).click(); } finally { Math.random = random; }
    }, seed);
  };
  await draw('edu-practice', seedFor(5));
  await expect(page.locator('.exercise-view')).toHaveAttribute('data-solved', 'yes');
  const coordinates = () => page.evaluate(() => window.__stabileo.nodeIds().map(id => window.__stabileo.nodePosition(id)));
  const shown = await coordinates();
  expect(shown.map(p => p?.x)).toEqual([0, 5]);
  await draw('edu-other-data', seedFor(3));
  expect(await coordinates()).toEqual(shown);
  await expect(page.locator('.edu-exercise-container').getByRole('alert')).toContainText('5');
  await expect(page.locator('.edu-exercise-name')).toContainText('Span 5 m');
});

test('@smoke known wrong result: #1927 — practice checks the entered sign for both magnitude questions', async ({ page }) => {
  const diagram = { question: 'Peak moment magnitude', unit: 'kN·m', answer: { kind: 'maxAbs', force: 'moment' } };
  const envelope = { ...EXERCISE, exercise: { ...EXERCISE.exercise, diagramQuestions: [diagram] } };
  await bootEducation(page, EDU_URL + '#edu-ex=' + Buffer.from(JSON.stringify(envelope)).toString('base64'));
  const magnitude = Math.abs(EXERCISE.exercise.model.nodalLoads[0]!.fy * EXERCISE.exercise.model.nodes[1]![0]);
  for (const step of ['diagrams', 'values']) {
    await page.getByTestId('edu-step-' + step).click();
    const section = page.locator('.step-section');
    const input = section.locator('.char-input input').first();
    for (const sign of [-1, 1]) {
      await input.fill(String(sign * magnitude));
      await section.locator('.verify-btn').last().click();
      await page.getByTestId('edu-step-' + step).click();
      await expect(input).toHaveClass(sign < 0 ? /verif-incorrect/ : /verif-correct/);
    }
  }
});

test('@smoke known wrong result: #1927 — a fixed exercise that cannot solve explains the failure in the catalog', async ({ page }) => {
  const exercise = { ...EXERCISE.exercise, model: { ...EXERCISE.exercise.model, nodes: [[0, 0], [0, 0]] } };
  await page.addInitScript(spec => {
    localStorage.setItem('stabileo.edu.exercises.v1', JSON.stringify([spec]));
  }, exercise);
  await page.goto(EDU_URL + '?e2e=1');
  await page.locator('.exercise-card-wrap .exercise-card').click();
  await expect(page.locator('.edu-welcome [role="alert"]')).toBeVisible();
  await expect(page.locator('.edu-welcome [role="alert"]')).not.toBeEmpty();
});
