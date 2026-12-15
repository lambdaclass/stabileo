import { RESULT_CHANGES } from '../full-registry';
import type { ResultChange } from '../registry';

export function unscopedChange(id: string, resultsVersion: number, over: Partial<ResultChange> = {}): ResultChange {
  const { title, explanation, changelog, date, prs } = RESULT_CHANGES.changes[0];
  return { title, explanation, changelog, date, prs, id, resultsVersion, area: 'analysis', when: {}, ...over };
}
