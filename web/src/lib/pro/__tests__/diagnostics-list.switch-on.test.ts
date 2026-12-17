import { afterEach, describe, expect, it } from 'vitest';
import { basicFindings, collectDiagnostics, groupDiagnostics, reviewCount, withoutIssueRef } from '../diagnostics-list';
import { modelStore, resultsStore, uiStore } from '../../store/index';
import type { SolverDiagnostic } from '../../engine/types';

const loose = (plate: string): SolverDiagnostic => ({
  source: 'model', severity: 'warning', code: 'PLATE_LOOSE_CORNER', message: 'Plate with loose nodes', details: { plate, nodes: '1, 2' },
});

describe('the diagnostics list', () => {
  afterEach(() => { resultsStore.clear3D(); modelStore.clear(); uiStore.analysisMode = '2d'; });

  it('groups findings that say the same thing, in the order they first appear', () => {
    const info: SolverDiagnostic = { source: 'model', severity: 'info', code: 'PHYSICAL_REVIEW', message: 'Review', details: { n: 2 } };
    const groups = groupDiagnostics([loose('M2'), info, loose('M3'), loose('L4')]);
    expect(groups.map((g) => [g.first.code, g.items.length])).toEqual([['PLATE_LOOSE_CORNER', 3], ['PHYSICAL_REVIEW', 1]]);
    expect(groups[0]!.items.map((d) => d.details?.plate)).toEqual(['M2', 'M3', 'L4']);
  });

  it('groups messages that differ only in their numbers', () => {
    const dof = (n: number): SolverDiagnostic => ({ source: 'solver', severity: 'warning', code: 'DOF_OVERCONSTRAINED', message: `DOF ${n} (node 121) is constrained by 2 constraints`, nodeIds: [121] });
    const groups = groupDiagnostics([dof(648), dof(649), dof(650)]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.items).toHaveLength(3);
  });

  it('keeps the engine issue numbers out of the sentence', () => {
    expect(withoutIssueRef('Verify the stability independently before designing. (#762)')).toBe('Verify the stability independently before designing.');
    expect(withoutIssueRef('Run a P-Delta analysis (#1551) first')).toBe('Run a P-Delta analysis first');
    expect(withoutIssueRef('Node #4 is loose')).toBe('Node #4 is loose');
  });

  it('counts a result notice once and identical model findings once', () => {
    uiStore.analysisMode = 'pro';
    const n1 = modelStore.addNode(0, 0, 0);
    const n2 = modelStore.addNode(5, 0, 0);
    modelStore.addElement(n1, n2, 'frame');
    modelStore.addSupport(n1, 'fixed');
    const clean = { displacements: [], reactions: [], elementForces: [] };
    const known = { code: 'known_issue', severity: 'warning', phase: 'NUM-INVARIANCE', value: 762, message: 'ENGINE' };
    resultsStore.setResults3D({ ...clean, structuredDiagnostics: [known] } as never);
    const before = groupDiagnostics(collectDiagnostics(true)).filter((g) => g.first.severity !== 'info').length;
    const count = reviewCount(true);
    expect(count.results).toBe(1);
    expect(count.model).toBe(before);
    expect(count.total).toBe(count.model + count.results);
    expect(groupDiagnostics(collectDiagnostics(true)).some((g) => g.first.code === 'known_issue'), 'a result notice is not also a model finding').toBe(false);
  });

  it('gives Basic one finding for each thing said, the gravest first, with every member it was said of', () => {
    const screened = (id: number): SolverDiagnostic => ({ source: 'assembly', severity: 'warning', code: 'unscreened', message: 'Second order not screened', elementIds: [id] });
    const info: SolverDiagnostic = { source: 'solver', severity: 'info', code: 'SPARSE', message: 'Sparse solver' };
    const failed: SolverDiagnostic = { source: 'solver', severity: 'error', code: 'EQ', message: 'Not in equilibrium' };
    resultsStore.setResults3D({ displacements: [], reactions: [], elementForces: [], solverDiagnostics: [info], structuredDiagnostics: [screened(1), screened(2), screened(3), failed] } as never);
    const found = basicFindings(true);
    expect(found.map((g) => g.first.severity)).toEqual(['error', 'warning', 'info']);
    expect(found[1]!.items.flatMap((d) => d.elementIds)).toEqual([1, 2, 3]);
  });
});

it.each([false, true])('actionable known-issue notices count once in 3D=%s', is3D => {
  modelStore.clear();
  resultsStore.clear();
  resultsStore.clear3D();
  const clean = { displacements: [], reactions: [], elementForces: [] };
  const publish = (findings: unknown[]) => {
    const result = { ...clean, structuredDiagnostics: findings } as never;
    if (is3D) resultsStore.setResults3D(result);
    else resultsStore.setResults(result);
  };
  try {
    publish([]);
    const base = reviewCount(is3D);
    const known = { code: 'known_issue', severity: 'warning', phase: 'NUM-INVARIANCE', value: 762, message: 'ENGINE', nodeIds: [121] };
    publish([known]);
    expect(collectDiagnostics(is3D)).toContainEqual(expect.objectContaining({ code: 'known_issue', nodeIds: [121] }));
    expect(reviewCount(is3D)).toEqual({ model: base.model, results: base.results + 1, total: base.total + 1 });
  } finally {
    resultsStore.clear();
    resultsStore.clear3D();
  }
});

it('known wrong result: #2670 — two model occurrences and a separate result notice have a total count of two', () => {
  modelStore.clear();
  resultsStore.clear3D();
  const n1 = modelStore.addNode(0,0,0), n2 = modelStore.addNode(5,0,0);
  modelStore.addElement(n1,n2);
  modelStore.addSupport(n1,'fixed3d');
  modelStore.addNodalLoad3D(n2,0,0,-1,0,0,0,1);
  const known = { code: 'known_issue', severity: 'warning', phase: 'NUM-INVARIANCE', value: 762, message: 'ENGINE' };
  resultsStore.setResults3D({ displacements: [], reactions: [{ nodeId: n1, fx: 0, fy: 0, fz: 1, mx: 0, my: -5, mz: 0 }], elementForces: [], solverDiagnostics: [loose('L1'), loose('L2')], structuredDiagnostics: [known] } as never);
  expect(resultsStore.solverDiagnostics3D.filter(f => f.code === 'PLATE_LOOSE_CORNER')).toHaveLength(2);
  expect(groupDiagnostics(collectDiagnostics(true)).filter(g => g.first.code === 'PLATE_LOOSE_CORNER')).toHaveLength(1);
  expect(reviewCount(true), collectDiagnostics(true).map(d => d.code + ' ' + d.message).join(' | ')).toEqual({ model: 1, results: 1, total: 2 });
  resultsStore.clear3D();
  modelStore.clear();
});
