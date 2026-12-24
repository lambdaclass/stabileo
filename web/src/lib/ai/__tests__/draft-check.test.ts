import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import '../../store/index';
import { t, tp } from '../../i18n';
import { draftFindings, noteRefused } from '../draft-check';

function floatingBeams(n: number) {
  for (let i = 0; i < n; i++) modelStore.addElement(modelStore.addNode(i * 10, 0, 5), modelStore.addNode(i * 10 + 3, 0, 5));
}

describe('what the review of a drafted building could not show', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); noteRefused([]); });

  it('counts the findings left out of the list, as something to fix', () => {
    floatingBeams(7);
    const left = draftFindings(true).filter((f) => f.text === tp('ai.draft.reviewOmitted', { n: 2 }));
    expect(left).toEqual([expect.objectContaining({ severity: 'warning', count: 2 })]);
  });

  it('says nothing was left out when the list is whole', () => {
    floatingBeams(5);
    const texts = draftFindings(true).map((f) => f.text);
    expect(texts.filter((x) => x.includes('floating'))).toHaveLength(5);
    expect([1, 2, 3].some((n) => texts.includes(tp('ai.draft.reviewOmitted', { n })))).toBe(false);
  });

  it('says last, as a note and not a problem, that the mechanism check did not run', () => {
    floatingBeams(1);
    const all = draftFindings(true);
    expect(all.at(-1)).toMatchObject({ severity: 'info', text: t('ai.draft.reviewNoRank') });
    expect(all[0]!.severity).toBe('error');
    expect(draftFindings(false).some((f) => f.severity === 'info')).toBe(false);
  });
});
