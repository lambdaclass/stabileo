import { fromLocalInput } from './local-deadline';
import type { Reveal } from '../../lib/api/assignments';

export interface AssignmentForm {
  title: string;
  duration: number;
  opens: string;
  closes: string;
  reveal: Reveal;
  invalidOpens: boolean;
  invalidCloses: boolean;
}

export type AssignmentProblem = '' | 'errTitle' | 'errDuration' | 'errInvalid' | 'errCloses' | 'errOrder' | 'errRevealNeedsClose';

export function assignmentProblem(f: AssignmentForm, editing: { opens_at: string; closes_at: string | null } | null, now = Date.now()): AssignmentProblem {
  const name = f.title.trim();
  if (!name || Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(name)).length > 120) return 'errTitle';
  if (!Number.isInteger(f.duration) || f.duration < 1 || f.duration > 600) return 'errDuration';
  const o = fromLocalInput(f.opens, editing?.opens_at);
  const c = fromLocalInput(f.closes, editing?.closes_at);
  if (f.invalidOpens || (f.opens && !o)) return 'errInvalid';
  if (f.invalidCloses || (f.closes && !c)) return 'errCloses';
  if (o && c && Date.parse(c) <= Date.parse(o)) return 'errOrder';
  if (!o && c && Date.parse(c) <= now) return 'errOrder';
  if (f.reveal === 'after_close' && !c) return 'errRevealNeedsClose';
  return '';
}
