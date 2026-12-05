import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import type { SolverDiagnostic } from '../../lib/engine/types';

const loose = (plate: string, nodes: string): SolverDiagnostic => ({
  source: 'model', severity: 'warning', code: 'PLATE_LOOSE_CORNER', message: 'plates.diag.looseCorner', objects: [{ kind: 'plate', id: 1 }], details: { plate, nodes },
});

const dof = (n: number): SolverDiagnostic => ({ source: 'solver', severity: 'warning', code: 'DOF_OVERCONSTRAINED', message: `DOF ${n} (node 121) is constrained by 2 constraints — last one wins`, nodeIds: [121] });

let extra: SolverDiagnostic[] = [];

vi.mock('../../lib/pro/diagnostics-list', async (original) => ({
  ...(await original<typeof import('../../lib/pro/diagnostics-list')>()),
  collectDiagnostics: () => [loose('M2', '118'), loose('M3', '119'), loose('L4', '17, 27'), dof(648), dof(649), ...extra],
}));

const { default: ProDiagnosticsTab } = await import('../pro/ProDiagnosticsTab.svelte');
const { resultsStore, uiStore } = await import('../../lib/store');
const { setLocale } = await import('../../lib/i18n');
const { ensureLocale } = await import('../../lib/i18n/store.svelte');

const visible = (html: string) => html.replace(/<!--[^>]*-->/g, '').replace(/<[^>]+>/g, ' ');

describe('PRO Diagnostics', () => {
  afterEach(() => { resultsStore.clear3D(); uiStore.analysisMode = '2d'; setLocale('en'); });

  it('says one message once with how many it covers, in the reader\'s language, without engine issue numbers', async () => {
    await ensureLocale('es');
    setLocale('es');
    uiStore.analysisMode = 'pro';
    resultsStore.setResults3D({ displacements: [], reactions: [], elementForces: [],
      structuredDiagnostics: [{ code: 'known_issue', severity: 'warning', phase: 'NUM-INVARIANCE', value: 762, message: 'ENGINE' }] } as never);
    const html = render(ProDiagnosticsTab).body;
    expect(html.match(/data-testid="diag-group"/g)).toHaveLength(2);
    expect(html).toContain('data-count="3"');
    expect(html.match(/data-testid="diag-group-item"/g)).toHaveLength(5);
    expect(visible(html)).toContain('El grado de libertad … (nodo …) está sujeto a … restricciones');
    expect(visible(html)).toContain('El grado de libertad 649 (nodo 121) está sujeto a 2 restricciones');
    expect(visible(html)).toContain('×3');
    expect(visible(html)).toContain('nodos: 17, 27');
    expect(visible(html)).not.toMatch(/\bnodes:/);
    expect(visible(html)).not.toContain('#762');
    expect(html).toContain('data-testid="diag-review-count" data-count="3"');
    expect(visible(html)).toContain('3 avisos para revisar (2 del modelo, 1 de los resultados)');
  });
});

it('counts a linked result warning only in results and localizes the solver group heading', async () => {
  await ensureLocale('es');
  setLocale('es');
  uiStore.analysisMode = 'pro';
  resultsStore.setResults3D({ displacements: [], reactions: [], elementForces: [],
    structuredDiagnostics: [{ code: 'known_issue', severity: 'warning', phase: 'NUM-INVARIANCE', value: 762, message: 'ENGINE', nodeIds: [121] }] } as never);
  try {
    extra = [{ source: 'solver', severity: 'warning', code: 'known_issue', message: resultsStore.knownIssues3D.messages[0]!, nodeIds: [121] }];
    const html = render(ProDiagnosticsTab).body;
    expect(visible(html)).toContain('3 avisos para revisar (2 del modelo, 1 de los resultados)');
    expect(visible(html)).toContain('El grado de libertad … (nodo …) está sujeto a … restricciones');
  } finally {
    extra = [];
    resultsStore.clear3D();
    uiStore.analysisMode = '2d';
    setLocale('en');
  }
});
