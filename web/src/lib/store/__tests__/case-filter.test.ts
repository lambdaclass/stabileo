import { describe, it, expect } from 'vitest';
import { caseMarked, marksState, toggleCaseMark } from '../case-filter';

describe('marking the load cases to show', () => {
  const all = [1, 2, 3];
  it('starts with every case, unmarks one, and is every case again once the last is marked back', () => {
    let marks = toggleCaseMark(null, all, 2);
    expect(marks).toEqual([1, 3]);
    expect([caseMarked(marks, 1), caseMarked(marks, 2)]).toEqual([true, false]);
    expect(marksState(marks, all)).toBe('some');
    marks = toggleCaseMark(marks, all, 2);
    expect(marks).toBeNull();
  });
  it('shows only the ones marked after clearing them all', () => {
    let marks = toggleCaseMark([], all, 3);
    expect(marks).toEqual([3]);
    marks = toggleCaseMark(marks, all, 1);
    expect(marks).toEqual([3, 1]);
    expect(marksState([], all)).toBe('none');
    expect(marksState([1, 2, 3], all)).toBe('all');
  });
});
