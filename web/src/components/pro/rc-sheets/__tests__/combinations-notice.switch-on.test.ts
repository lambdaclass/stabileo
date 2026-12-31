import { afterEach, beforeEach, expect, it } from 'vitest';
import { render } from 'svelte/server';
import ProRcSheetsTab from '../ProRcSheetsTab.svelte';
import RcSheetsWorkspace from '../RcSheetsWorkspace.svelte';
import ProMasonrySheetsTab from '../../masonry-sheets/ProMasonrySheetsTab.svelte';
import MasonrySheetsWorkspace from '../../masonry-sheets/MasonrySheetsWorkspace.svelte';
import ProOtherSheetsTab from '../../other-sheets/ProOtherSheetsTab.svelte';
import OtherSheetsWorkspace from '../../other-sheets/OtherSheetsWorkspace.svelte';
import ProSteelSheetsTab from '../../steel-sheets/ProSteelSheetsTab.svelte';
import SteelSheetsWorkspace from '../../steel-sheets/SteelSheetsWorkspace.svelte';
import { modelStore, uiStore } from '../../../../lib/store';
import { combinationGaps, heldStatus } from '../../../../lib/store/combination-gaps.svelte';
import { currentRcNotices } from '../../../../lib/store/rc-sheets-notices';
import { currentSteelNotices } from '../../../../lib/store/steel-sheets-notices';
import { sheetNotices } from '../../../../lib/store/sheet-notices.svelte';
import { setLocale } from '../../../../lib/i18n';

const all = () => [...currentRcNotices(null), ...currentSteelNotices()];

beforeEach(() => {
  setLocale('en');
  uiStore.analysisMode = 'pro';
  modelStore.clear();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
  modelStore.addElement(a, b, 'frame');
  modelStore.addNodalLoad3D(b, 0, 0, -10, 0, 0, 0, 1);
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
});
afterEach(() => { sheetNotices.reopen(all()); modelStore.clear(); uiStore.analysisMode = '3d'; });

const SCREENS: Record<string, () => string> = {
  'the concrete panel': () => render(ProRcSheetsTab).body,
  'the concrete sheets': () => render(RcSheetsWorkspace, { props: { tab: 'beam', onclose: () => {} } }).body,
  'the steel panel': () => render(ProSteelSheetsTab).body,
  'the steel sheets': () => render(SteelSheetsWorkspace, { props: { onclose: () => {} } }).body,
  'the other panel': () => render(ProOtherSheetsTab).body,
  'the other sheets': () => render(OtherSheetsWorkspace).body,
  'the masonry panel': () => render(ProMasonrySheetsTab).body,
  'the masonry sheets': () => render(MasonrySheetsWorkspace, { props: { state: { kind: 'none' }, onclose: () => {} } }).body,
};
const notice = (html: string) => /<div class="sc[^"]*"[^>]*data-testid="code-combinations"[^>]*>.*?<\/div>/s.exec(html)?.[0];

it.each(Object.entries(SCREENS))('%s keeps the combinations notice in sight with every other notice closed, and nothing in it closes it', (_, screen) => {
  expect(combinationGaps().map((g) => g.kind)).toEqual(['none']);
  expect(notice(screen())).toBeTruthy();
  sheetNotices.close(all());
  const html = screen();
  expect(html).not.toContain('data-testid="sheet-notices"');
  expect(notice(html)).toBeTruthy();
  expect(notice(html)).not.toMatch(/sheet-notices-close|aria-label="Dismiss"|>×</);
  expect([heldStatus('ok'), heldStatus('warn'), heldStatus('fail')]).toEqual(['held', 'held', 'fail']);
});
