import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import '../../../lib/store/index';
import AiFlowBar from '../AiFlowBar.svelte';
import AiFootprint from '../AiFootprint.svelte';
import AiScopeCard from '../AiScopeCard.svelte';
import SeniorReviewCard from '../SeniorReviewCard.svelte';
import { t, tp, tpn } from '../../../lib/i18n';
import { nextSteps, type FlowState, type StepId } from '../../../lib/ai/flow/next-step';
import type { SeniorItem } from '../../../lib/review/senior-review';

const nothing = () => {};
const ids = (html: string) => [...html.matchAll(/data-testid="([^"]+)"/g)].map((m) => m[1]);
const buttons = (html: string) => [...html.matchAll(/<button[^>]*>/g)].map((m) => m[0]).filter((b) => b.includes('data-testid="ai-'));
const words = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const bar = (props: object) => render(AiFlowBar, { props: { steps: [], onStep: nothing, onContinue: nothing, onReviewAgain: nothing, ...props } as never }).body;
const REVIEW = { toFix: 2, fails: true, steelFails: false, onlySag: false, light: { steel: false, concrete: false }, partial: false, stale: false };
const state = (s: Partial<FlowState> = {}): FlowState => ({ hasModel: true, busy: false, solverIssues: 0, applied: false, review: null, ...s });
const draft = (over: object = {}) => ({ applyDisabled: false, discardDisabled: false, toFix: 0, onApply: nothing, onDiscard: nothing, onFix: nothing, ...over });

describe('the one place that says what comes next', () => {
  it('has a single filled button in every state, and none while there is nothing to do', () => {
    const filled = (html: string) => buttons(html).filter((b) => /\bprimary\b/.test(b)).length;
    for (const s of [state(), state({ review: REVIEW }), state({ solverIssues: 3 }), state({ review: { ...REVIEW, steelFails: true, stale: true } })]) expect(filled(bar({ steps: nextSteps(s) }))).toBe(1);
    expect(filled(bar({ pending: draft({ toFix: 2 }) }))).toBe(1);
    expect(filled(bar({ stale: true }))).toBe(1);
    expect(ids(bar({}))).toEqual([]);
  });

  it('shows one thing at a time: the draft over the steps, the work under way over the draft', () => {
    const steps = nextSteps(state()), pending = draft(), now = { stage: 'steel', done: 3, total: 12 };
    expect(ids(bar({ steps }))).toContain('ai-next-actions');
    const held = ids(bar({ steps, pending }));
    expect(held).toContain('ai-draft-actions');
    expect(held).not.toContain('ai-next-actions');
    const run = ids(bar({ steps, pending, now, onCancel: nothing }));
    expect(run).toEqual(expect.arrayContaining(['ai-flow-run', 'ai-flow-cancel']));
    expect(run).not.toContain('ai-apply');
  });

  it('offers a draft to apply, to discard and, only with something wrong in it, to have the AI fix', () => {
    expect(ids(bar({ pending: draft() }))).toEqual(['ai-draft-actions', 'ai-apply', 'ai-discard']);
    expect(words(bar({ pending: draft({ toFix: 3 }) }))).toContain(tpn('ai.flow.fix', 3));
    const off = buttons(bar({ pending: draft({ toFix: 1, applyDisabled: true }) }));
    expect(off.map((b) => /\bdisabled\b/.test(b))).toEqual([true, false, false]);
  });

  it('says how far the work is, and that ending it keeps what was read', () => {
    const at = words(bar({ now: { stage: 'steel', done: 3, total: 12, secondsLeft: 20.4 }, keeps: true, onCancel: nothing }));
    for (const said of ['3 / 12', tp('ai.flow.left', { s: 20 }), t('ai.flow.finish')]) expect(at).toContain(said);
    expect(words(bar({ now: { stage: 'solving', done: 0, total: 0 }, keeps: true, onCancel: nothing }))).toContain(t('app.cancel'));
    expect(words(bar({ now: { stage: 'steel', done: 3, total: 12 }, onCancel: nothing }))).toContain(t('app.cancel'));
    expect(ids(bar({ working: true }))).toEqual(['ai-flow-run']);
  });

  it('asks which model to go on from when it was changed after its review, with both ways open', () => {
    const html = bar({ steps: nextSteps(state({ review: { ...REVIEW, stale: true } })), stale: true });
    expect(ids(html)).toEqual(['ai-stale', 'ai-stale-continue', 'ai-stale-review']);
    expect(words(html)).toContain(t('ai.flow.stale'));
    expect(buttons(html).some((b) => /\bdisabled\b/.test(b))).toBe(false);
  });

  it('calls the review by what it does, and says what spends AI', () => {
    expect(words(bar({ steps: nextSteps(state()) }))).toContain(t('ai.chip.review'));
    expect(words(bar({ steps: nextSteps(state()), solved: false }))).toContain(t('ai.chip.solveReview'));
    const all: StepId[] = ['fix-solver', 'review', 'fix', 'lighten', 'shrink', 'review-again'];
    for (const id of all) {
      const html = bar({ steps: [{ id, primary: true, n: 2 }] });
      expect(words(html), id).not.toMatch(/ai\.(flow|chip)\./);
      expect(buttons(html), id).toHaveLength(1 + (html.includes('data-testid="ai-flow-cost"') ? 1 : 0));
    }
  });
});

describe('the ways to correct what a review found', () => {
  it('names the three by how far they go, the recommended one marked, in the words of a correction', () => {
    const spec = { modify: 'Sizes', keep: '', adapt: 'And bracing', rebuild: 'All of it', recommended: 'adapt' as const };
    const html = render(AiScopeCard, { props: { spec, repair: true, chosen: null, active: true, onChoose: nothing, onAskAgain: nothing } as never }).body;
    expect(ids(html)).toEqual(['ai-scope-card', 'ai-scope-modify', 'ai-scope-adapt', 'ai-scope-rebuild']);
    for (const way of ['modify', 'adapt', 'rebuild']) expect(words(html)).toContain(t(`ai.repair.way.${way}`));
    expect(buttons(html).find((b) => b.includes('"ai-scope-adapt"'))).toMatch(/\bfirst\b/);
  });
});

describe('the two ways to take a change', () => {
  const spec = { modify: 'Swap the 12 columns', keep: 'the roof', rebuild: 'A new shed', recommended: 'modify' as const };
  const card = (over: object = {}) => render(AiScopeCard, { props: { spec, chosen: null, active: true, onChoose: nothing, onAskAgain: nothing, ...over } as never }).body;

  it('puts the recommended one first and says what each does and what stays', () => {
    expect(ids(card())).toEqual(['ai-scope-card', 'ai-scope-modify', 'ai-scope-rebuild']);
    expect(ids(card({ spec: { ...spec, recommended: 'rebuild' } }))).toEqual(['ai-scope-card', 'ai-scope-rebuild', 'ai-scope-modify']);
    for (const said of [spec.modify, spec.rebuild, tp('ai.scope.keep', { what: spec.keep }), t('ai.ask.recommended')]) expect(words(card())).toContain(said);
  });

  it('puts adapting the affected elements in the middle, says which they are, and drops it when there are none', () => {
    const three = { ...spec, affected: 'the 10 columns', adapt: 'Latticed columns under the runway', recommended: 'adapt' as const };
    const html = card({ spec: three });
    expect(ids(html).filter((id) => id !== 'ai-scope-affected')).toEqual(['ai-scope-card', 'ai-scope-modify', 'ai-scope-adapt', 'ai-scope-rebuild']);
    expect(words(html)).toContain(tp('ai.scope.affected', { what: three.affected }));
    expect(buttons(html).find((b) => b.includes('"ai-scope-adapt"'))).toMatch(/\bfirst\b/);
    expect(words(html).split(t('ai.ask.recommended'))).toHaveLength(2);
    expect(ids(card())).not.toContain('ai-scope-adapt');
    expect(words(card({ spec: three, chosen: 'adapt', active: false, kept: true }))).toContain(t('ai.scope.keptAdapt'));
  });

  it('stays as a record once answered, and lets the choice be asked again only where it still holds', () => {
    const done = card({ chosen: 'modify', active: false, kept: true });
    expect(buttons(done).filter((b) => b.includes('"ai-scope-modify"') || b.includes('"ai-scope-rebuild"')).every((b) => /\bdisabled\b/.test(b))).toBe(true);
    expect(ids(done)).toContain('ai-scope-ask-again');
    expect(ids(card({ chosen: 'rebuild', active: false, kept: true }))).not.toContain('ai-scope-ask-again');
  });
});

describe('what a draft does to the model it was asked on', () => {
  const foot = (over: object, more: object = {}) => render(AiFootprint, { props: { footprint: { added: 0, changed: 0, removed: 0, same: 0, touched: [], whole: false, supports: { added: 0, changed: 0, removed: 0 }, loads: { added: 0, changed: 0, removed: 0 }, ...over }, pending: true, onOnlyAsked: nothing, onOnlySelection: nothing, ...more } as never }).body;

  it('counts what is new, changed, gone and as it was, and shows it on the model', () => {
    const html = foot({ added: 12, removed: 1, same: 40, touched: [1, 2] });
    for (const said of [tpn('ai.foot.added', 12), tpn('ai.foot.removed', 1), tpn('ai.foot.same', 40)]) expect(words(html)).toContain(said);
    expect(ids(html)).toEqual(['ai-footprint', 'ai-show-touched']);
    expect(ids(foot({ added: 1, touched: [1] }, { pending: false }))).toEqual(['ai-footprint']);
    expect(words(foot({}))).toContain(t('ai.foot.none'));
  });

  it('says what happens to supports and loads when no member changes', () => {
    const html = foot({ same: 3, supports: { added: 0, changed: 2, removed: 0 }, loads: { added: 1, changed: 0, removed: 1 } });
    expect(words(html)).toContain(`${t('interop.diff.kind.support')} ~2`);
    expect(words(html)).toContain(`${t('interop.diff.kind.loads')} +1 −1`);
    expect(words(foot({ supports: { added: 0, changed: 1, removed: 0 } }))).not.toContain(t('ai.foot.none'));
  });

  it('warns of what changes beyond the selection the draft was asked with, and offers the change of the selection alone', () => {
    const html = foot({ changed: 10, touched: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }, { beyond: { members: [1, 2, 3, 4, 5, 6, 9, 10], supports: 0, loads: 2 } });
    expect(words(html)).toContain(tp('ai.foot.beyond', { what: `${t('interop.diff.kind.member')} 1-6, 9-10 · ${t('interop.diff.kind.loads')} 2` }));
    expect(ids(html)).toEqual(['ai-footprint', 'ai-show-touched', 'ai-beyond-selection', 'ai-only-selection']);
    expect(ids(foot({ changed: 2, touched: [7, 8] }, { beyond: { members: [], supports: 0, loads: 0 } }))).toEqual(['ai-footprint', 'ai-show-touched']);
    expect(ids(foot({ changed: 10, touched: [1] }, { beyond: { members: [1], supports: 0, loads: 0 }, pending: false }))).toEqual(['ai-footprint', 'ai-beyond-selection']);
  });

  it('warns of a draft that takes the place of the whole model and offers the change alone', () => {
    const html = foot({ added: 80, removed: 60, whole: true, touched: [9] });
    expect(words(html)).toContain(tp('ai.foot.whole', { n: 60 }));
    expect(ids(html)).toEqual(['ai-footprint', 'ai-only-asked']);
  });
});

describe('the review on its card', () => {
  const item = (key: string, status: SeniorItem['status'], over: Partial<SeniorItem> = {}): SeniorItem => ({ key, status, title: `title ${key}`, ...over });
  const card = (items: SeniorItem[], over: object = {}) => render(SeniorReviewCard, { props: { review: { items }, ...over } as never }).body;

  it('leaves what is fine folded under what is not', () => {
    const html = card([item('a', 'ok'), item('b', 'fail'), item('c', 'info'), item('d', 'warn')]);
    const rest = html.indexOf('data-testid="senior-rest"');
    for (const [key, folded] of [['b', false], ['d', false], ['a', true], ['c', true]] as const) expect(html.indexOf(`senior-${key}"`) > rest, key).toBe(folded);
    expect(ids(card([item('a', 'ok')]))).not.toContain('senior-rest');
  });

  it('has something to show on the model for bars, nodes and slabs, and says when the model changed after it', () => {
    const shows = (over: Partial<SeniorItem>) => words(card([item('a', 'fail', over)])).includes(t('senior.show'));
    expect([shows({ elementIds: [1] }), shows({ nodeIds: [1] }), shows({ plateIds: [1] }), shows({})]).toEqual([true, true, true, false]);
    expect(ids(card([item('a', 'fail')], { changed: true }))).toContain('senior-outdated');
    expect(ids(card([item('a', 'fail')]))).not.toContain('senior-outdated');
  });

  it('offers the AI\'s reading of the results only when it is given a way to ask it', () => {
    expect(ids(card([item('a', 'fail')], { onReadAi: nothing }))).toContain('ai-read-results');
    expect(ids(card([item('a', 'fail')]))).not.toContain('ai-read-results');
  });
});
