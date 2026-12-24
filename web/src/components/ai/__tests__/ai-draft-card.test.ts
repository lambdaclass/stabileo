import { describe, it, expect } from 'vitest';
import { render } from 'svelte/server';
import AiDraftCard from '../AiDraftCard.svelte';
import { t, tp } from '../../../lib/i18n';
import type { DraftFinding } from '../../../lib/ai/draft-check';

const finding = (severity: DraftFinding['severity'], text: string): DraftFinding => ({ severity, text, count: 1, elementIds: [], nodeIds: [] });
const body = (findings: DraftFinding[]) => render(AiDraftCard, { props: { findings, pending: true, onAskFix: () => {} } }).body;

describe('the checks on a draft', () => {
  it('shows a note on what was not checked without counting it or offering to fix it', () => {
    const html = body([finding('info', 'not checked yet')]);
    expect(html).toContain('not checked yet');
    expect(html).toContain(t('ai.check.clean'));
    expect(html).not.toContain('data-testid="ai-draft-ask-fix"');
  });

  it('counts and offers to fix only the problems when there are both', () => {
    const html = body([finding('error', 'a floating beam'), finding('info', 'not checked yet')]);
    expect(html).toContain('a floating beam');
    expect(html).toContain('not checked yet');
    expect(html).toContain(tp('ai.check.count', { n: 1 }));
    expect(html).toContain('data-testid="ai-draft-ask-fix"');
  });
});
