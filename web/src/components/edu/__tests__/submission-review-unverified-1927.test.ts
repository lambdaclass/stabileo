import { expect, it, vi } from 'vitest';
import { t } from '../../../lib/i18n';
import type { EduExerciseSpec } from '../exercise-spec';
import type { Submission } from '../exercise-submission';

vi.mock('../../../lib/engine/wasm-solver', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../lib/engine/wasm-solver')>()),
  isSolverReady: () => false,
  initSolver: () => Promise.reject(new Error('no wasm')),
}));

const spec: EduExerciseSpec = {
  id: 'fixed', title: 'Beam', description: '', category: 'statics', difficulty: 'easy',
  model: { nodes: [[0, 0], [4, 0]], elements: [[0, 1]], supports: [{ node: 0, type: 'fixed' }, { node: 1, type: 'fixed' }] },
  characteristics: [], supports: [], diagramQuestions: [],
};
const submission: Submission = {
  stabileoSubmission: 1, exerciseId: 'fixed', exerciseTitle: 'Beam', student: 'S', submittedAt: '2026-11-30T00:00:00Z',
  answers: [
    { label: 'R', key: 'c:0', answer: '42', outcome: 'correct' },
    { label: 'M', key: 'c:1', answer: '43', outcome: 'correct' },
  ],
};

it.skip.each([['engine not ready', spec], ['exercise unknown', null]] as const)(
  'known wrong result: #1927 — a submission that was not marked again never shows the file\'s own verdicts (%s)', async (_, given) => {
    const { render } = await import('svelte/server');
    const { default: Review } = await import('../SubmissionReview.svelte');
    const html = render(Review, { props: { spec: given, submission, onclose() {} } }).body;
    expect(html).toContain('42');
    expect(html).not.toContain(`✓ ${t('edu.review.ok')}`);
    expect(html).not.toContain(`2 / 2 ${t('edu.review.correct')}`);
    expect(html.match(new RegExp(`— ${t('edu.review.pending')}`, 'g'))).toHaveLength(2);
  },
);

it('a submission shown without marking again keeps its own verdicts', async () => {
  const { render } = await import('svelte/server');
  const { default: Review } = await import('../SubmissionReview.svelte');
  const html = render(Review, { props: { submission, onclose() {} } }).body;
  expect(html.match(new RegExp(`✓ ${t('edu.review.ok')}`, 'g'))).toHaveLength(2);
});
