import { describe, expect, it } from 'vitest';
import { assignmentProblem, type AssignmentForm } from '../assignment-form';
import { toLocalInput } from '../local-deadline';

const now = Date.parse('2026-11-30T12:00:00Z');
const opensAt = '2026-11-01T09:00:00.000Z';
const closesAt = '2026-11-02T09:00:00.000Z';
const closed = { opens_at: opensAt, closes_at: closesAt };

function form(over: Partial<AssignmentForm> = {}): AssignmentForm {
  return { title: 'Exam', duration: 60, opens: toLocalInput(opensAt), closes: toLocalInput(closesAt), reveal: 'after_close', invalidOpens: false, invalidCloses: false, ...over };
}

describe('assignment form validation', () => {
  it('lets a teacher rename or change the reveal of an assignment whose window has already closed', () => {
    expect(assignmentProblem(form({ title: 'Renamed' }), closed, now)).toBe('');
    expect(assignmentProblem(form({ reveal: 'on_submit' }), closed, now)).toBe('');
  });

  it('refuses an edit that clears the opening, because the server then opens it now, after its past close', () => {
    expect(assignmentProblem(form({ opens: '' }), closed, now)).toBe('errOrder');
  });

  it('refuses a new assignment that opens now and closed in the past, and accepts one that closes later', () => {
    expect(assignmentProblem(form({ opens: '' }), null, now)).toBe('errOrder');
    expect(assignmentProblem(form({ opens: '', closes: toLocalInput('2026-12-01T09:00:00.000Z') }), null, now)).toBe('');
  });

  it('refuses a window that closes at or before it opens, editing or not', () => {
    const same = form({ closes: toLocalInput(opensAt) });
    expect(assignmentProblem(same, closed, now)).toBe('errOrder');
    expect(assignmentProblem(same, null, now)).toBe('errOrder');
  });
});
