import { describe, expect, it } from 'vitest';
import { withContent, type ReviewFinding } from '../client';

const f = (over: Partial<ReviewFinding>): ReviewFinding => ({ title: '', severity: 'info', explanation: '', relatedDiagnostics: [], affectedIds: [], recommendation: '', ...over });

describe('the findings of an AI review', () => {
  it('drop the ones with nothing written and keep any with a title, an explanation or a recommendation', () => {
    const kept = withContent([f({}), f({ title: '  ' }), f({ title: 'Columns slender' }), f({ explanation: 'x' }), f({ recommendation: 'y' })]);
    expect(kept.map((k) => k.title || k.explanation || k.recommendation)).toEqual(['Columns slender', 'x', 'y']);
  });
});
