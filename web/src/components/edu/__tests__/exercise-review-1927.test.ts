import { beforeAll, expect, it, vi } from 'vitest';
import { initSolver } from '../../../lib/engine/wasm-solver';
import { i18n, setLocale, t } from '../../../lib/i18n';
import { getExerciseSpecs } from '../exercise-data';
import { gradeAttempt, examSubmission } from '../exam-grading';
import { buildFromSpec, type ModelSpec, type EduExerciseSpec } from '../exercise-spec';
import { formatAnswer, markNumber, matchingSubmissionSpec, remarkSubmission } from '../exercise-marking';
import { exerciseRevision, solveModel, specModelData, variantOf } from '../exercise-variant';
import { sketchTruth } from '../sketch-truth';

beforeAll(async () => { await initSolver(); });
const beam: ModelSpec = {
  nodes: [[0, 0], [4, 0]], elements: [[0, 1]], supports: [{ node: 0, type: 'fixed' }, { node: 1, type: 'fixed' }],
  distributedLoads: [{ element: 0, qI: -1, qJ: -1 }],
};
const exercise = (): EduExerciseSpec => ({
  id: 'fixed', title: 'Beam', description: '', category: 'statics', difficulty: 'easy',
  model: { ...beam }, characteristics: [], supports: [], diagramQuestions: [],
});

it('known wrong result: #1927 loaded fixed-fixed deflection needs recoverable stiffness', async () => {
  const result = solveModel(beam);
  if (typeof result === 'string') throw new Error(result);
  const model = specModelData(beam);
  const q = { diagram: 'D' } as const;
  const mid = sketchTruth(q, result, model)![20]!;
  const length = beam.nodes[1]![0] - beam.nodes[0]![0];
  const section = model.sections.get(1)!;
  const { effectiveBendingInertia } = await import('../../../lib/engine/solver-service');
  const ei = model.materials.get(1)!.e * 1000 * effectiveBendingInertia(section);
  expect(mid).toBeCloseTo(1000 * beam.distributedLoads![0]!.qI * length ** 4 / (384 * ei), 8);
  for (const incomplete of [{ ...model, materials: new Map() }, { ...model, sections: new Map() }]) {
    expect(sketchTruth(q, result, incomplete)).toBeNull();
    expect(sketchTruth({ diagram: 'M' }, result, incomplete)).toEqual(sketchTruth({ diagram: 'M' }, result, model));
  }
});

it.each(['hinge', 'section'])('known wrong result: #1927 unavailable %s cannot partially build an exercise', kind => {
  const api = { addNode: vi.fn(() => 1), addElement: vi.fn(() => 1), addSupport: vi.fn(), addNodalLoad: vi.fn(), addDistributedLoad: vi.fn() };
  const model: ModelSpec = kind === 'hinge' ? { ...beam, hinges: [{ element: 0, end: 'end' }] } : { ...beam, profile: 'IPE 300' };
  const previous = i18n.locale;
  try {
    setLocale('es');
    expect(() => buildFromSpec(model, api)).toThrow(t(kind === 'hinge' ? 'edu.builder.hinge' : 'edu.builder.memberProperties'));
  } finally { setLocale(previous); }
  expect(api.addNode).not.toHaveBeenCalled();
  buildFromSpec(beam, api);
  expect(api.addElement).toHaveBeenCalledTimes(1);
});

it('known wrong result: #1927 a small nonzero answer must survive formatting and marking', () => {
  for (const correct of [-0.004, 0.004]) {
    expect(markNumber('0', correct, true)).toBe('incorrect');
    expect(markNumber(formatAnswer(correct), correct, true)).toBe('correct');
    expect(Number(formatAnswer(correct))).not.toBe(0);
  }
});

it('known wrong result: #1927 a signed extreme retains its sign through review', () => {
  const spec = exercise();
  spec.characteristics = [{ label: 'minimum', unit: 'kN·m', answer: { kind: 'extreme', force: 'moment', sign: 'min' } }];
  const row = gradeAttempt(spec, 0, {})!.answers[0]!;
  expect(Number(row.expected)).toBeLessThan(0);
  for (const [answer, correct] of [[row.expected!, 1], [String(-Number(row.expected)), 0]] as const) {
    expect(gradeAttempt(spec, 0, examSubmission(spec, 0, [{ ...row, answer }]))?.correct).toBe(correct);
  }
});

it('known wrong result: #1927 unavailable stress truth withholds a grade even for a blank answer', () => {
  const spec = exercise();
  spec.characteristics = [{ label: 'stress', unit: 'MPa', answer: { kind: 'stress', measure: 'sigmaMin', t: 0, element: 0 } }];
  expect(gradeAttempt(spec, 0, {})).toBeNull();
  spec.model.profile = 'IPE 300';
  expect(gradeAttempt(spec, 0, {})?.correct).toBe(0);
});

it('known wrong result: #1927 an unkeyed fixed submission cannot be regraded as blank', () => {
  const spec = exercise();
  spec.supports = [{ nodeIndex: 0, label: 'A', dofs: ['Ry'] }];
  const submission = examSubmission(spec, 0, [{ label: 'A', answer: '2', outcome: 'correct' }]);
  expect(remarkSubmission(spec, submission)).toBeNull();
  expect(submission.answers[0]!.answer).toBe('2');
});

it('known wrong result: #1927 the same catalog draw can be regraded in a second locale', () => {
  const previous = i18n.locale;
  try {
    setLocale('en');
    const built = () => getExerciseSpecs().find(s => s.id === 'cantilever-point')!;
    const en = variantOf(built(), 42);
    const submission = { ...examSubmission(en, 42, []), exerciseRevision: exerciseRevision(en) };
    setLocale('es');
    const es = variantOf(built(), 42);
    expect(es.description).not.toBe(en.description);
    expect(remarkSubmission(built(), submission)).not.toBeNull();
  } finally { setLocale(previous); }
});

it('known wrong result: #1927 — numerical zero has a unit and cannot mask a nonzero expected answer', () => {
  const forceZero = Number.EPSILON / 1000;
  const stressZero = Number.EPSILON / 1000000;
  for (const [unit, zero] of [['kN', forceZero], ['kN·m', forceZero], ['MPa', stressZero], ['m³', Number.EPSILON]] as const) {
    for (const sign of [-1, 1]) {
      expect(markNumber(String(sign * zero), 0, true, unit)).toBe('correct');
      expect(markNumber(String(sign * zero * 2), 0, true, unit)).toBe('incorrect');
      expect(markNumber('0', sign * zero, true, unit)).toBe('incorrect');
    }
  }
  expect(markNumber(String(forceZero), 0, true, 'MPa')).toBe('incorrect');
  expect(markNumber(String(stressZero), 0, true, 'custom')).toBe('incorrect');
});

it('known wrong result: #1927 — magnitude inputs must be nonnegative in both question groups', () => {
  const ex = exercise();
  const quantity = { kind: 'maxAbs', force: 'moment' } as const;
  ex.diagramQuestions = [{ question: 'Magnitude', unit: 'kN·m', answer: quantity }];
  ex.characteristics = [{ label: 'Magnitude', unit: 'kN·m', answer: quantity }];
  const reference = gradeAttempt(ex, 5, {})!;
  expect(reference.answers).toHaveLength(2);
  for (const sign of [-1, 1]) {
    const rows = reference.answers.map(a => ({ ...a, answer: String(sign * Number(a.expected)) }));
    expect(gradeAttempt(ex, 5, examSubmission(ex, 5, rows))?.correct).toBe(sign > 0 ? 2 : 0);
  }
});

it('known wrong result: #1927 — a timed hand-in retains its exercise revision', () => {
  const ex = exercise();
  const revision = exerciseRevision(variantOf(ex, 1));
  const saved = { ...examSubmission(ex, 7, []), exerciseRevision: revision };
  expect(gradeAttempt(ex, 1, saved)?.submission.exerciseRevision).toBe(revision);
  ex.model = { ...beam, distributedLoads: [{ element: 0, qI: -2, qJ: -2 }] };
  expect(gradeAttempt(ex, 1, saved)).toBeNull();
});

it.each([false, true])('known wrong result: #1927 — sketches cantilever displacement normal to the member, vertical=%s', async vertical => {
  const length = 3, load = 2;
  const model: ModelSpec = { nodes: [[0, 0], vertical ? [0, length] : [length, 0]], elements: [[0, 1]], supports: [{ node: 0, type: 'fixed' }],
    nodalLoads: [vertical ? { node: 1, fx: -load } : { node: 1, fy: load }] };
  const result = solveModel(model);
  if (typeof result === 'string') throw new Error(result);
  const data = specModelData(model);
  const { effectiveBendingInertia } = await import('../../../lib/engine/solver-service');
  const ei = 1000 * data.materials.get(1)!.e * effectiveBendingInertia(data.sections.get(1)!);
  const tip = 1000 * load * length ** 3 / (3 * ei);
  const samples = sketchTruth({ diagram: 'D' }, result, data)!;
  expect(samples[0]).toBe(0);
  expect(samples.at(-1)).toBeCloseTo(tip, 8);
});

it('known wrong result: #1927 — a result station near the support stays distinct from the endpoint', async () => {
  const ex = exercise();
  ex.diagramQuestions = [{ question: 'Station', unit: 'kN·m', answer: { kind: 'at', t: 0.0004, element: 0, force: 'moment' } }];
  const { explainAnswer } = await import('../exam-explain');
  const previous = i18n.locale;
  try {
    for (const lang of ['en', 'tr', 'es']) {
      setLocale(lang);
      const station = new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 2 }).format(0.0004);
      expect.soft(explainAnswer(variantOf(ex), 'd:0')).toContain(station);
    }
  } finally { setLocale(previous); }
});

it('reviews the matching built-in revision when the library has an edited copy of the same exercise', () => {
  const original = exercise();
  const edited = { ...original, model: { ...original.model, nodes: [[0, 0], [8, 0]] as [number, number][] } };
  const file = { ...examSubmission(original, 0, []), exerciseRevision: exerciseRevision(variantOf(original)) };
  expect(matchingSubmissionSpec([edited, original], file)).toBe(original);
  expect(matchingSubmissionSpec([edited], file)).toBeNull();
  expect(matchingSubmissionSpec([original], { ...file, exerciseId: 'different' })).toBeNull();
});

it('known wrong result: #1927 — ambiguous historical submissions cannot be assigned by list order', () => {
  const original = exercise();
  const edited = { ...original, model: { ...original.model, nodes: [[0, 0], [8, 0]] as [number, number][] } };
  const file = examSubmission(original, 0, []);
  expect(matchingSubmissionSpec([edited, original], file)).toBeNull();
  expect(matchingSubmissionSpec([original, edited], file)).toBeNull();
  expect(matchingSubmissionSpec([original, { ...original }], file)).toBe(original);
});

it.each([{ hinges: [{ element: 1, end: 'end' }] }, { hinges: [{ element: 0, end: 'side' }] },
  { truss: [-1] }, { truss: [1] }])('known wrong result: #1927 — invalid member references cannot enter either solver or the canvas', async fields => {
  const { fromFile } = await import('../exercise-capture');
  const model = { ...beam, ...fields } as ModelSpec;
  const input = { ...exercise(), model };
  for (const solverType of ['linear', 'pdelta'] as const) {
    expect.soft(typeof solveModel(model, solverType)).toBe('string');
    expect.soft(fromFile(JSON.stringify({ stabileoExercise: 1, exercise: { ...input, solverType } })).ok).toBe(false);
  }
  const api = { addNode: vi.fn(), addElement: vi.fn(), addSupport: vi.fn(), addNodalLoad: vi.fn(), addDistributedLoad: vi.fn(), addHinge: vi.fn() };
  expect(() => buildFromSpec(model, api)).toThrow();
  expect(api.addNode).not.toHaveBeenCalled();
});

it('known wrong result: #1927 — a questions-only handout imports with its marking key removed', async () => {
  const { fromFile } = await import('../exercise-capture');
  const base = exercise();
  const redacted = { ...base, characteristics: [{ label: 'Moment', unit: 'kN·m' }] };
  expect(fromFile(JSON.stringify({ stabileoExercise: 1, questionsOnly: true, exercise: redacted })).ok).toBe(true);
});

it('known wrong result: #1927 — author lint finds the unsampled coincident span', async () => {
  const { lintVariants } = await import('../exercise-variant');
  const base = exercise();
  base.params = { values: { L: { min: 1, max: 64, step: 1 } } };
  base.model = { ...beam, nodes: [[0, 0], ['L - 19', 0]] };
  expect(lintVariants(base, { seeds: 0 }).problems.length).toBeGreaterThan(0);
});

it('known wrong result: #1927 — answers for an unspecified degree use the restrained structure', async () => {
  const base = { ...exercise(), kinematicQuestion: { classification: 'hyperstatic' as const } };
  const { explainAnswer } = await import('../exam-explain');
  expect(explainAnswer(variantOf(base, 0), 'kd')).toMatch(/\b3\b/);
  const grade = gradeAttempt(base, 0, examSubmission(base, 0, [{ label: 'degree', key: 'kd', answer: '3', outcome: 'pending' }]));
  expect(grade?.answers.find(a => a.key === 'kd')).toMatchObject({ outcome: 'correct', expected: '3' });
});

it('known wrong result: #1927 — Arabic decimal answers are graded in practice and on review', () => {
  const original = i18n.locale;
  try {
    setLocale('ar');
    expect(markNumber('١٢٫٥', 12.5, true)).toBe('correct');
    setLocale('en');
    expect(markNumber('١٢٫٥', 12.5, true)).toBe('correct');
    expect(markNumber('١٢٫٥٫٠', 12.5, true)).toBe('pending');
  } finally { setLocale(original); }
});

it('known wrong result: #1927 — reopening the exam restores the original empty workspace', async () => {
  const { modelStore } = await import('../../../lib/store');
  const { showExamExercise, leaveExamExercise } = await import('../exercise-session');
  const { toExercise } = await import('../exercises');
  leaveExamExercise();
  modelStore.clear();
  const ex = toExercise(variantOf(exercise()));
  showExamExercise(ex);
  showExamExercise(ex);
  expect(modelStore.nodes.size).toBe(2);
  leaveExamExercise();
  expect(modelStore.nodes.size).toBe(0);
});

it('known wrong result: #1927 — a localized negative reaction round trips in practice and review', () => {
  const raw = new Intl.NumberFormat('ar-EG').format(-12.5);
  expect(markNumber(raw, -12.5, true)).toBe('correct');
  expect(markNumber(raw, 12.5, true)).toBe('incorrect');
});

it('known wrong result: #1927 — homework with missing stress truth cannot earn a score', async () => {
  const spec = exercise();
  spec.characteristics = [{ label: 'stress', unit: 'MPa', answer: { kind: 'stress', measure: 'sigmaMin', t: 0, element: 0 } }];
  const submission = examSubmission(spec, 0, [{ label: 'stress', key: 'c:0', answer: '42', outcome: 'correct' }]);
  const { render } = await import('svelte/server');
  const { default: Review } = await import('../SubmissionReview.svelte');
  const html = render(Review, { props: { spec, submission, onclose() {} } }).body;
  expect.soft(remarkSubmission(spec, submission)).toBeNull();
  expect.soft(html).toContain(t('edu.review.remarkFailed'));
  expect(html).not.toMatch(/class="score\b/);
  spec.model.profile = 'IPE 300';
  expect(remarkSubmission(spec, submission)?.answers[0]?.expected).toBeDefined();
});

it('known wrong result: #1927 — fixed answer keys must agree with the assigned structure', async () => {
  const { playableVariant } = await import('../exercise-variant');
  const spec = exercise();
  spec.model = { ...beam, supports: [{ node: 0, type: 'fixed' }], distributedLoads: [], nodalLoads: [{ node: 1, fy: -1 }] };
  spec.diagramShapeQuestions = [{ diagram: 'M', correct: 'cubic' }];
  expect.soft(() => playableVariant(spec)).toThrow();
  expect.soft(gradeAttempt(spec, 0, {})).toBeNull();
  spec.diagramShapeQuestions[0]!.correct = 'linear';
  expect(playableVariant(spec)).toBeDefined();
  spec.diagramShapeQuestions = [];
  spec.model.supports.push({ node: 1, type: 'rollerX' });
  for (const key of [{ classification: 'isostatic' }, { classification: 'hyperstatic', degree: 2 }] as const) {
    spec.kinematicQuestion = key;
    expect.soft(() => playableVariant(spec)).toThrow();
    expect.soft(gradeAttempt(spec, 0, {})).toBeNull();
  }
  spec.kinematicQuestion = { classification: 'hyperstatic', degree: 1 };
  expect(playableVariant(spec)).toBeDefined();
});

it('known wrong result: #1927 — the submitted sketch preview distinguishes equal endpoints with different powers', async () => {
  const { render } = await import('svelte/server');
  const { default: Review } = await import('../SubmissionReview.svelte');
  const preview = (power: 'linear' | 'quadratic') => {
    const submission = { stabileoSubmission: 1 as const, exerciseId: 'sketch', exerciseTitle: 'Moment', student: '', submittedAt: '',
      answers: [{ key: 'sk:0', label: 'M', diagram: 'M' as const, answer: '', outcome: 'pending' as const,
        sketch: { points: [{ t: 0, value: 0 }, { t: 1, value: 2 }], powers: [power] } }] };
    const html = render(Review, { props: { submission, onclose() {} } }).body;
    const curve = /<path[^>]*class="ds-curve[^"]*"[^>]*d="([^"]+)"/.exec(html);
    expect(curve).not.toBeNull();
    return curve![1];
  };
  expect(preview('linear')).not.toEqual(preview('quadratic'));
});

it('ambiguous comma grouping cannot silently change the force by three orders of magnitude', () => {
  const previous = i18n.locale;
  try {
    setLocale('en');
    expect(markNumber('1,000', 1, true, 'kN')).toBe('pending');
    expect(markNumber('1000', 1000, true, 'kN')).toBe('correct');
    setLocale('es');
    expect(markNumber('1,5', 1.5, true, 'kN')).toBe('correct');
    expect(markNumber('1.005', 1.005, true, 'kN')).toBe('correct');
  } finally { setLocale(previous); }
});

it('a sketch is graded against its own member row, never the row in its array slot', () => {
  const frame: ModelSpec = {
    nodes: [[0, 0], [4, 0], [8, 0]], elements: [[0, 1], [1, 2]],
    supports: [{ node: 0, type: 'fixed' }, { node: 2, type: 'pinned' }],
    distributedLoads: [{ element: 0, qI: -10, qJ: -10 }],
  };
  const result = solveModel(frame);
  if (typeof result === 'string') throw new Error(result);
  const model = specModelData(frame);
  const second = sketchTruth({ diagram: 'M', elementIndex: 1 }, result, model)!;
  const first = sketchTruth({ diagram: 'M', elementIndex: 0 }, result, model)!;
  expect(first).not.toEqual(second);
  const reordered = { ...result, elementForces: [...result.elementForces].reverse() };
  expect(sketchTruth({ diagram: 'M', elementIndex: 0 }, reordered, model)).toEqual(first);
  expect(sketchTruth({ diagram: 'M', elementIndex: 1 }, reordered, model)).toEqual(second);
  const firstMissing = { ...result, elementForces: result.elementForces.filter((f) => f.elementId !== 1) };
  expect(firstMissing.elementForces).toHaveLength(1);
  for (const diagram of ['N', 'V', 'M', 'D'] as const) {
    expect(sketchTruth({ diagram, elementIndex: 0 }, firstMissing, model)).toBeNull();
  }
  expect(sketchTruth({ diagram: 'M', elementIndex: 1 }, firstMissing, model)).toEqual(second);
  expect(sketchTruth({ diagram: 'M', elementIndex: 2 }, result, model)).toBeNull();
});

it('known wrong result: #1927 — the grading mode is part of the exercise revision', () => {
  const graded = variantOf(exercise(), 1);
  const unmarked = variantOf({ ...exercise(), questionsOnly: true }, 1);
  expect(exerciseRevision(unmarked)).not.toBe(exerciseRevision(graded));
  expect(exerciseRevision(variantOf({ ...exercise(), questionsOnly: undefined }, 1))).toBe(exerciseRevision(graded));
  expect(exerciseRevision(graded)).toBe(exerciseRevision(variantOf(exercise(), 1)));
});

it.skip('known wrong result: #1927 — a submission that cannot be marked again does not show the student file\'s own verdicts', async () => {
  const spec = exercise();
  spec.characteristics = [{ label: 'stress', unit: 'MPa', answer: { kind: 'stress', measure: 'sigmaMin', t: 0, element: 0 } }];
  const submission = examSubmission(spec, 0, [
    { label: 'stress', key: 'c:0', answer: '42', outcome: 'correct' },
    { label: 'stress again', key: 'c:0', answer: '43', outcome: 'incorrect' },
  ]);
  const { render } = await import('svelte/server');
  const { default: Review } = await import('../SubmissionReview.svelte');
  const html = render(Review, { props: { spec, submission, onclose() {} } }).body;
  expect(remarkSubmission(spec, submission)).toBeNull();
  expect(html).toContain(t('edu.review.remarkFailed'));
  expect(html).toContain('42');
  expect(html).not.toContain(`✓ ${t('edu.review.ok')}`);
  expect(html).not.toContain(`✗ ${t('edu.review.bad')}`);
  expect(html.match(new RegExp(`— ${t('edu.review.pending')}`, 'g'))).toHaveLength(2);
  const unknown = render(Review, { props: { spec: null, submission, onclose() {} } }).body;
  expect(unknown).toContain(`✓ ${t('edu.review.ok')}`);
});
