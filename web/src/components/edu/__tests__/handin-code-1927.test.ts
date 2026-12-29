import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as submission from '../exercise-submission';
import type { Submission } from '../exercise-submission';

const base: Submission = {
  stabileoSubmission: 1, exerciseId: 'cantilever', exerciseTitle: 'Cantilever', student: 'Ana', submittedAt: '2026-11-30T10:00:00.000Z',
  answers: [
    { key: 'r:0:Fy', label: 'R1 Fy', answer: '10', unit: 'kN', outcome: 'correct', revealed: false },
    { key: 'sk:0', label: 'M sketch', answer: '', sketch: { points: [{ t: 0, value: -20 }, { t: 1, value: 0 }], powers: ['linear'] }, outcome: 'correct', revealed: false },
  ],
} as Submission;

describe('known wrong result: #1927 — a hand-in code belongs to the answers it was made from', () => {
  const { issuedCode, handInCode } = submission as unknown as {
    issuedCode: (issued: { code: string; of: string } | null, now: Submission) => string;
    handInCode: (sub: Submission) => { code: string; of: string };
  };

  it('is shown while the submission is unchanged, even at a later moment', () => {
    const issued = handInCode(base);
    expect(issued.code).toBe(submission.toSubmissionCode(base));
    expect(issuedCode(issued, { ...base, submittedAt: '2026-11-30T10:05:00.000Z' })).toBe(issued.code);
  });

  it('is withdrawn after a sketch, a typed answer, a verdict or the name changes', () => {
    const issued = handInCode(base);
    const sketch = base.answers[1]!;
    const changed: Submission[] = [
      { ...base, answers: [base.answers[0]!, { ...sketch, sketch: { points: [{ t: 0, value: -25 }, { t: 1, value: 0 }], powers: ['linear'] } } as typeof sketch] },
      { ...base, answers: [{ ...base.answers[0]!, answer: '12' }, sketch] },
      { ...base, answers: [{ ...base.answers[0]!, outcome: 'incorrect' }, sketch] },
      { ...base, student: 'Ana B' },
    ];
    for (const now of changed) expect(issuedCode(issued, now)).toBe('');
    expect(issuedCode(null, base)).toBe('');
  });

  it('is the only way the exercise view shows a code', () => {
    const view = readFileSync(new URL('../EduExerciseView.svelte', import.meta.url), 'utf8');
    const shown = view.match(/<textarea class="handin-code"[^>]*value=\{(\w+)\}/)?.[1];
    expect(shown).toBeDefined();
    expect(view).toMatch(new RegExp(`const ${shown} = \\$derived\\(issuedCode\\(`));
    expect(view.match(new RegExp(`\\b${shown}\\s*=`, 'g'))).toHaveLength(1);
  });
});
