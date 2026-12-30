import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import RecheckNotice from '../RecheckNotice.svelte';
import { recheckStore } from '../../lib/store/recheck.svelte';
import { t, tp, setLocale } from '../../lib/i18n';
import { OFFERED_LOCALES } from '../../lib/i18n/offered';

function htmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;');
}

vi.mock('../../lib/store/file', () => ({ saveWorkspaceSettled: vi.fn() }));
vi.mock('../../lib/actions/recheck', () => ({
  rerunAnalysisAndDesign: vi.fn(),
  recheckKey: (key: string) => key,
}));

afterEach(() => { vi.restoreAllMocks(); recheckStore.reset(); setLocale('en'); });

it('opens nothing over the project: a strip once checked, and the changes when asked for, without changing the project stamp', async () => {
  const project = {
    analysisMode: 'pro',
    materials: [[1, { id: 1, e: 200000, fy: 250 }]],
    elements: [[1, { id: 1, type: 'frame', materialId: 1, nodeI: 1, nodeJ: 2 }]],
  } as const;
  // Use mutable tuples for the saved-project API.
  recheckStore.openProject(JSON.parse(JSON.stringify(project)));
  const stamp = recheckStore.capture();
  const html = render(RecheckNotice).body;
  expect(recheckStore.pending).toBe(true);
  expect(recheckStore.noticeOpen).toBe(true);
  expect(html).not.toContain('data-testid="recheck-overlay"');
  expect(html).not.toContain('data-testid="recheck-stale-banner"');
  await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
  const changes = recheckStore.assessment!.changes;
  expect(changes.map(c => c.id)).toContain('cirsoc301-tension-needs-connection');
  const strip = render(RecheckNotice).body;
  expect(strip).not.toContain('data-testid="recheck-overlay"');
  expect(strip).toContain('data-testid="recheck-stale-banner"');
  expect(strip).toContain('data-testid="recheck-banner-rerun"');
  recheckStore.review();
  const loaded = render(RecheckNotice).body;
  // Native dialog is required: aria-modal on a div cannot outrank the mobile desk.
  expect(loaded).toMatch(/<dialog[^>]*role="dialog"[^>]*data-testid="recheck-overlay"/);
  expect(loaded).toContain(t('recheck.title'));
  expect(loaded).not.toContain(t('recheck.checkingTitle'));
  for (const change of changes) {
    expect(loaded).toContain(`data-change-id="${change.id}"`);
  }
  expect(loaded).not.toContain(t('recheck.loading'));
  expect(recheckStore.capture()).toEqual(stamp);
  expect(recheckStore.stale).toBe(true);
  expect(recheckStore.noticeOpen).toBe(true);
});

it('says the generated loads are older when the project was solved in this build', async () => {
  recheckStore.openProject(JSON.parse(JSON.stringify({
    analysisMode: 'pro',
    elements: [[1, { id: 1, type: 'frame', materialId: 1, nodeI: 1, nodeJ: 2 }]],
    loads: [{ type: 'distributed3d', data: { caseId: 1, generatedBy: 'cirsoc-101' } }],
    designData: { loadBasis: {} },
    solvedWith: { ...recheckStore.capture(), analyses: ['linear'] },
  })));
  await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
  recheckStore.review();
  const html = render(RecheckNotice).body;
  expect(html).toContain('data-change-id="generated-area-loads-headroom"');
  expect(html).toContain(t('recheck.introLoads').split('{to}')[0]!);
  expect(html).toContain('data-testid="recheck-regenerate"');
  expect(html).toContain(t('autoLoad.autoGenBtn'));
  expect(html).not.toContain('data-testid="recheck-rerun"');
  expect(html).not.toContain(t('recheck.staleWarning'));
});

it('offers both actions when a notice mixes generated-load and solve changes', async () => {
  recheckStore.openProject(JSON.parse(JSON.stringify({
    analysisMode: 'pro',
    materials: [[1, { id: 1, e: 200000, fy: 250 }]],
    elements: [[1, { id: 1, type: 'frame', materialId: 1, nodeI: 1, nodeJ: 2 }]],
    loads: [{ type: 'distributed3d', data: { caseId: 1, generatedBy: 'cirsoc-101' } }],
    designData: { loadBasis: {} },
  })));
  await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
  const ids = recheckStore.assessment!.changes.map((c) => c.id);
  expect(ids).toContain('generated-area-loads-headroom');
  expect(ids).toContain('cirsoc301-tension-needs-connection');
  recheckStore.review();
  const html = render(RecheckNotice).body;
  expect(html).toContain('data-testid="recheck-regenerate"');
  expect(html).toContain('data-testid="recheck-rerun"');
  expect(html).toContain(t('recheck.staleWarning'));
});

it.each(OFFERED_LOCALES.filter((l) => l !== 'en'))('shows the complete result-change notice for language %s', async (locale) => {
  const project = {
    analysisMode: 'pro',
    materials: [[1, { id: 1, e: 200000, fy: 250 }]],
    elements: [[1, { id: 1, type: 'frame', materialId: 1, nodeI: 1, nodeJ: 2 }]],
  } as const;
  setLocale(locale);
  recheckStore.openProject(JSON.parse(JSON.stringify(project)));
  await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
  const changes = recheckStore.assessment!.changes;
  expect(changes.map(c => c.id)).toContain('cirsoc301-tension-needs-connection');
  recheckStore.review();
  const html = render(RecheckNotice).body;
  for (const change of changes) {
    const title = change.title[locale], explanation = change.explanation[locale];
    if (locale === 'hu' && (!title || !explanation)) {
      const notice = html.split(`data-change-id="${change.id}"`)[1].split('</li>')[0];
      expect(notice).toContain(htmlText(change.title.en));
      expect(notice).toContain(htmlText(change.explanation.en));
      continue;
    }
    if (title === undefined || explanation === undefined) throw new Error(`Missing ${locale} notice for ${change.id}`);
    expect(title, change.id).not.toBe(change.title.en);
    expect(html).toContain(htmlText(title));
    expect(html).toContain(htmlText(explanation));
    expect(html).not.toContain(htmlText(change.explanation.en));
  }
});

it('does not claim results changed when the change list could not be loaded', () => {
  vi.spyOn(recheckStore, 'loadFailed', 'get').mockReturnValue(true);
  vi.spyOn(recheckStore, 'pending', 'get').mockReturnValue(true);
  vi.spyOn(recheckStore, 'noticeOpen', 'get').mockReturnValue(true);
  vi.spyOn(recheckStore, 'assessment', 'get').mockReturnValue({ solvedVersion: 1, currentVersion: 2, older: true, newer: false, changes: [], advisories: [], maybe: [] });
  expect(render(RecheckNotice).body, 'the strip says so').toContain(t('recheck.loadFailed'));
  recheckStore.review();
  const html = render(RecheckNotice).body;
  expect(html).toContain('data-testid="recheck-overlay"');
  expect(html).toContain(t('recheck.checkingTitle'));
  expect(html).toContain(t('recheck.loadFailed'));
  expect(html).not.toContain(t('recheck.title'));
  expect(html).toMatch(/<button[^>]*disabled[^>]*data-testid="recheck-rerun"/);
});


it('known wrong result: #2099 — renders a complete English snow notice when Hungarian is incomplete', async () => {
  const { RESULT_CHANGES } = await import('../../lib/provenance/full-registry');
  const { i18n } = await import('../../lib/i18n');
  const entry = RESULT_CHANGES.changes.find(c => c.id === 'snow-roof-step')!;
  vi.stubGlobal('__PUBLIC_FEATURES__', { ...__PUBLIC_FEATURES__, research: true });
  recheckStore.review();
  vi.spyOn(i18n, 'locale', 'get').mockReturnValue('hu');
  vi.spyOn(recheckStore, 'pending', 'get').mockReturnValue(false);
  vi.spyOn(recheckStore, 'noticeOpen', 'get').mockReturnValue(true);
  try {
    for (const translated of ['neither', 'title', 'explanation', 'both']) {
      const change = {
        ...entry,
        title: { ...entry.title, ...(translated === 'title' || translated === 'both' ? { hu: 'Magyar cím' } : {}) },
        explanation: { ...entry.explanation, ...(translated === 'explanation' || translated === 'both' ? { hu: 'Magyar magyarázat' } : {}) },
      };
      vi.spyOn(recheckStore, 'assessment', 'get').mockReturnValue({ solvedVersion: 1, currentVersion: RESULT_CHANGES.currentResultsVersion, older: true, newer: false, changes: [change], advisories: [], maybe: [] });
      const html = render(RecheckNotice).body;
      expect(html).toContain(htmlText(translated === 'both' ? change.title.hu! : change.title.en));
      expect(html).toContain(htmlText(translated === 'both' ? change.explanation.hu! : change.explanation.en));
    }
  } finally { vi.unstubAllGlobals(); }
});

it('known wrong result: #2233 hand-entered snow still offers regeneration after a current solve', async () => {
  recheckStore.reset();
  recheckStore.noteSolved('linear');
  recheckStore.openProject({
    analysisMode: 'pro',
    loadCases: [{ id: 1, type: 'S' }],
    loads: [{ type: 'distributed3d', data: { caseId: 1, elementId: 1 } }],
    combinations: [{ id: 1, name: 'Saved CIRSOC companion', factors: [{ caseId: 1, factor: 0.5 }] }],
    solvedWith: recheckStore.capture(),
  });
  await recheckStore.retry();
  recheckStore.review();
  const html = render(RecheckNotice).body;
  for (const id of ['snow-companion-basis', 'snow-combination-validation', 'snow-pair-coverage']) expect(html).toContain(`data-change-id="${id}"`);
  expect(html).toContain('data-testid="recheck-regenerate"');
  expect(html).not.toContain('data-testid="recheck-rerun"');
});

it('renders the malformed-input notice for a saved null load', async () => {
  recheckStore.openProject(JSON.parse('{"analysisMode":"2d","loads":[null]}'));
  await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
  recheckStore.review();
  expect(render(RecheckNotice).body).toContain('data-change-id="malformed-authored-loads"');
});

it('after a solve in this build the strip still says what the project came through, until it is closed', async () => {
  recheckStore.openProject({ elements: [[1, { type: 'frame' }]] } as never, 'pro');
  await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
  recheckStore.noteSolved('linear');
  recheckStore.assessment!.advisories.map((a) => a.analysis).filter((a) => !!a).forEach((a) => recheckStore.noteSolved(a!));
  expect(recheckStore.stale).toBe(false);
  expect(recheckStore.noticeOpen).toBe(true);
  const html = render(RecheckNotice).body;
  const n = recheckStore.assessment!.changes.length + recheckStore.assessment!.advisories.length;
  expect(html).toContain(tp('recheck.bannerSolved', { n }));
  expect(html).toContain('data-testid="recheck-banner-details"');
  expect(html).toContain('data-testid="recheck-banner-dismiss"');
  expect(html).not.toContain('data-testid="recheck-banner-rerun"');
  recheckStore.acknowledge();
  expect(render(RecheckNotice).body).not.toContain('data-testid="recheck-stale-banner"');
});

it('a stale project keeps its strip after its changes were read, and another project opens with nothing over it', async () => {
  recheckStore.openProject({ elements: [[1, { type: 'frame' }]] } as never, 'pro');
  await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
  recheckStore.review();
  recheckStore.acknowledge();
  recheckStore.closeReview();
  const html = render(RecheckNotice).body;
  expect(html).toContain('data-testid="recheck-stale-banner"');
  expect(html).toContain('data-testid="recheck-banner-dismiss"');
  recheckStore.review();
  recheckStore.openProject({ elements: [[2, { type: 'frame' }]] } as never, 'pro');
  await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
  expect(render(RecheckNotice).body).not.toContain('data-testid="recheck-overlay"');
});
