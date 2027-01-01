/** Each piece of the project's data reaches the outputs that promise it, and a share link carries it with the units. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { historyStore, modelStore, tabManager, uiStore } from '..';
import { projectSetup } from '../project-setup.svelte';
import { listing } from '../listings';
import { generateShareURL, loadFromShareLink } from '../../utils/url-sharing';
import { generateCalcReportHtml, type CalcReportData } from '../../engine/calc-report';
import type { ProjectInfo } from '../../model/project-info';

const INFO: ProjectInfo = {
  client: 'Acme <S.A.>', job: 'Torre Sur', jobNumber: 'EX-77', site: 'Calle 9', designer: { name: 'Ana D.', date: '2026-02-01' }, checker: { name: 'Luis C.' }, approver: { name: 'Eva A.' },
  revisions: [{ code: 'A', date: '2026-01-01' }, { code: 'B', date: '2026-02-02', note: 'fundaciones' }],
};
const SAID = ['Torre Sur', 'EX-77', 'Calle 9', 'Ana D.', 'Luis C.', 'Eva A.', '2026-02-02', 'fundaciones'];

beforeEach(() => {
  vi.stubGlobal('location', { origin: 'https://x.test', pathname: '/app', hash: '', search: '' });
  vi.stubGlobal('window', Object.assign(new EventTarget(), { location }));
  uiStore.analysisMode = '2d';
  modelStore.clear({ newProject: true }); projectSetup.startNew(); historyStore.clear(); tabManager.init();
  modelStore.addNode(0, 0); modelStore.addNode(4, 0); modelStore.addElement(1, 2, 'frame'); modelStore.addSupport(1, 'fixed');
  modelStore.setProjectInfo(INFO);
});
afterEach(() => vi.unstubAllGlobals());

describe('the project\'s data', () => {
  it('is all on the cover of the report of every mode, escaped', () => {
    const data = {
      config: { projectName: 'Viga', engineerName: 'Ana D.', companyName: '', date: '1 Jan 2026', notes: '' }, projectInfo: INFO,
      is3D: false, analysisMode: '2D', provenance: { kind: 'single' }, hasDesignChecks: false,
      nodes: [], elements: [], materials: [], sections: [], supports: [], loads: [], loadCases: [], combinations: [],
    } as unknown as CalcReportData;
    const html = generateCalcReportHtml(data);
    for (const s of [...SAID, 'Acme &lt;S.A.&gt;']) expect(html).toContain(s);
    expect(html).not.toContain('<S.A.>');
    expect(html.split('Ana D.').length - 1).toBe(1);
    expect(generateCalcReportHtml({ ...data, projectInfo: undefined })).toContain('Ana D.');
  });

  it('is all in its listing, the current revision included', () => {
    const cells = listing('project', 'en').rows.map((r) => String(r.value)).join('\n');
    for (const s of ['Acme <S.A.>', ...SAID]) expect(cells).toContain(s);
  });

  for (const mode of ['2d', '3d', 'pro'] as const) {
    it(`travels in a ${mode} link with the units, and opening it says so without touching the other tab`, () => {
      uiStore.analysisMode = mode;
      projectSetup.setUnits({ system: 'MKS', decimals: { force: 2 } });
      const { url } = generateShareURL()!;
      const first = tabManager.activeTabId!;
      tabManager.createTab();
      projectSetup.setSystem('Imperial');
      const toast = vi.spyOn(uiStore, 'toast');
      expect(loadFromShareLink(url)).toBe(true);
      expect(modelStore.elements.size).toBe(1);
      expect(projectSetup.units).toEqual({ system: 'MKS', decimals: { force: 2 } });
      expect(modelStore.projectInfo).toEqual(INFO);
      expect(toast.mock.calls.filter(([, tone]) => tone === 'info')).toHaveLength(1);
      tabManager.switchTab(first);
      expect(projectSetup.units).toEqual({ system: 'MKS', decimals: { force: 2 } });
    });
  }
});
