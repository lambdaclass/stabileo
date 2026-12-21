/** Which load cases are marked to be shown: `null` is every case, so a case added later is shown too. */
export type CaseMarks = number[] | null;

export const caseMarked = (marks: CaseMarks, id: number): boolean => marks === null || marks.includes(id);

export function toggleCaseMark(marks: CaseMarks, all: readonly number[], id: number): CaseMarks {
  if (marks === null) return all.filter((c) => c !== id);
  if (marks.includes(id)) return marks.filter((c) => c !== id);
  const next = [...marks, id];
  return all.every((c) => next.includes(c)) ? null : next;
}

export function marksState(marks: CaseMarks, all: readonly number[]): 'all' | 'none' | 'some' {
  if (marks === null) return 'all';
  const n = all.filter((c) => marks.includes(c)).length;
  return n === 0 ? 'none' : n === all.length ? 'all' : 'some';
}
