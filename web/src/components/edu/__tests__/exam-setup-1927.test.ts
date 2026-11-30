import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe.skip('known wrong result: #1927 — an exam whose engine fails to load is not called unreadable', () => {
  it('names the engine when it cannot start, and the exercise only when building it fails', async () => {
    const { prepareExam } = await import('../exam-setup');
    await expect(prepareExam(() => Promise.reject(new Error('wasm')), () => 1)).resolves.toEqual({ failed: 'engine' });
    await expect(prepareExam(() => Promise.resolve(), () => { throw new Error('bad'); })).resolves.toEqual({ failed: 'exercise' });
    await expect(prepareExam(() => Promise.resolve(), () => 7)).resolves.toEqual({ built: 7 });
  });

  it('shows the engine message, with the retry, in the exam panel', () => {
    const panel = readFileSync(new URL('../ExamPanel.svelte', import.meta.url), 'utf8');
    expect(panel).toMatch(/prepareExam\(/);
    expect(panel).toMatch(/setupFailed === 'engine'[\s\S]{0,200}t\('engine\.unavailable'\)/);
  });
});
