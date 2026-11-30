import { expect, it, vi } from 'vitest';
import { t } from '../../../lib/i18n';
import type { EduExerciseSpec } from '../exercise-spec';

vi.mock('../../../lib/engine/wasm-solver', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../lib/engine/wasm-solver')>()),
  isWasmReady: () => false,
  initSolver: () => Promise.reject(new Error('no wasm')),
}));
vi.mock('../../../lib/engine/solver-service', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../lib/engine/solver-service')>()),
  validateAndSolve2D: () => { throw new Error('no wasm'); },
}));

const plain: EduExerciseSpec = {
  id: 'beam', title: 'Beam', description: '', category: 'statics', difficulty: 'easy',
  model: {
    nodes: [[0, 0], [4, 0]], elements: [[0, 1]],
    supports: [{ node: 0, type: 'pinned' }, { node: 1, type: 'rollerX' }],
    distributedLoads: [{ element: 0, qI: -5 }],
  },
  characteristics: [], supports: [{ label: 'A', nodeIndex: 0, dofs: 'auto' }], diagramQuestions: [],
};
const file = (exercise: unknown) => JSON.stringify({ stabileoExercise: 1, exercise });

it('a non-parametric exercise file imports without the engine', async () => {
  const { fromFile } = await import('../exercise-capture');
  const result = fromFile(file(plain));
  expect(result).toEqual({ ok: true, exercise: plain });
});

it('a parametric exercise file without the engine is refused as engine not ready', async () => {
  const { fromFile } = await import('../exercise-capture');
  const parametric = { ...plain, params: { values: { L: { min: 4, max: 6, step: 1 } } } };
  const result = fromFile(file(parametric));
  expect(result).toEqual({ ok: false, error: t('edu.engineNotReady') });
});

it('a file that is not an exercise is still refused for what it is without the engine', async () => {
  const { fromFile } = await import('../exercise-capture');
  expect(fromFile('{')).toEqual({ ok: false, error: t('edu.capture.errNotJson') });
});
