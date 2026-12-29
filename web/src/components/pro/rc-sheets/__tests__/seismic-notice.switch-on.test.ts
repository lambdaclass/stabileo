import { afterEach, expect, it } from 'vitest';
import { modelStore } from '../../../../lib/store';
import { currentRcNotices } from '../../../../lib/store/rc-sheets-notices';
import { rcSheetsData, setRcOption, setSheetCode } from '../../../../lib/store/rc-sheets.svelte';

afterEach(() => { modelStore.clear(); });
const notice = () => currentRcNotices(null).find((n) => n.id === 'seismic');

it('the sheets ask to turn chapter 18 on where a seismic case carries loads, and to reconsider it where none does', () => {
  modelStore.clear();
  setSheetCode('cirsoc201-2025');
  expect(notice()).toBeUndefined();
  setRcOption('seismic', true);
  expect(notice()?.tone).toBe('info');
  const quake = modelStore.model.loadCases.find((c) => c.type === 'E')!.id;
  modelStore.addNodalLoad3D(modelStore.addNode(0, 0, 3), 50, 0, 0, 0, 0, 0, quake);
  expect(notice()).toBeUndefined();
  setRcOption('seismic', false);
  expect(notice()?.tone).toBe('warning');
  notice()!.action!.run();
  expect(rcSheetsData().seismic).toBe(true);
  expect(notice()).toBeUndefined();
});
