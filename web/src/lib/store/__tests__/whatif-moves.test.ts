import { nodeEditorReach } from '../../whatif/node-editor-reach';
/**
 * "What if?" moves things, not only scales them: a point load along its member, a nodal load to
 * another node, a support to another node, a node (and the members meeting it) to another place.
 * Each is checked against the statics of a simply supported beam, and none survives leaving.
 */
import { describe, it, expect, beforeEach, afterEach, vi, onTestFinished } from 'vitest';
import { modelStore, historyStore, uiStore } from '..';
import * as calc from '../../engine/live-calc';
import { resultsStore } from '..';
import { render } from 'svelte/server';
import WhatIfMembers from '../../../components/whatif/WhatIfMembers.svelte';
import WhatIfPanel from '../../../components/WhatIfPanel.svelte';
import { i18n, setLocale } from '../../i18n';
import { whatIf } from '../whatif.svelte';
import { fmtQ, unitQ, displayUnits } from '../display-units.svelte';
import { loadLabel } from '../../whatif/load-label';
import type { AnalysisResults3D } from '../../engine/types-3d';
import type { Load } from '../model.svelte';
import { percentChange, response2D, response3D } from '../../whatif/response';

const P = -12;
let n1 = 0, n2 = 0, n3 = 0, m1 = 0, m2 = 0, s1 = 0, s3 = 0;

function beam() {
  n1 = modelStore.addNode(0, 0);
  n2 = modelStore.addNode(4, 0);
  n3 = modelStore.addNode(8, 0);
  m1 = modelStore.addElement(n1, n2);
  m2 = modelStore.addElement(n2, n3);
  s1 = modelStore.addSupport(n1, 'pinned');
  s3 = modelStore.addSupport(n3, 'rollerX');
}

function solve() {
  const r = modelStore.solve();
  if (!r || typeof r === 'string') throw new Error(String(r));
  return r;
}
function rz(r: ReturnType<typeof solve>, node: number) {
  const reaction = r.reactions.find(x => x.nodeId === node);
  expect(reaction).toBeDefined();
  return reaction!.rz;
}
const settle = () => vi.advanceTimersByTime(40);
function station(l: Load): { type: Load['type']; at: number } {
  switch (l.type) {
    case 'pointOnElement':
    case 'pointOnElement3d':
      return { type: l.type, at: l.data.a };
    case 'nodal':
    case 'nodal3d':
      return { type: l.type, at: l.data.nodeId };
    default:
      throw new Error(`no station for a ${l.type} load`);
  }
}
const point = (at: number) => ({ type: 'pointOnElement', at });
const nodal = (at: number) => ({ type: 'nodal', at });
const magnitude = (l: Load) => (l.data as { p?: number }).p ?? (l.data as { fz: number }).fz;

beforeEach(() => {
  whatIf.abandon();
  historyStore.clear();
  modelStore.clear();
  uiStore.analysisMode = '2d';
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  beam();
});
afterEach(() => {
  whatIf.abandon();
  vi.clearAllTimers();
  vi.useRealTimers();
  modelStore.clear();
});

describe('moving a point load along its member', () => {
  it('carries the reactions with it: R₁ = P(L − x)/L', () => {
    modelStore.addPointLoadOnElement(m1, 1, P);
    whatIf.open();
    expect(rz(solve(), n1)).toBeCloseTo(-P * 7 / 8, 9);
    whatIf.setLoadAt(0, 3);
    settle();
    expect((modelStore.model.loads[0].data as { a: number }).a).toBe(3);
    const r = solve();
    expect(rz(r, n1)).toBeCloseTo(-P * 5 / 8, 9);
    expect(rz(r, n3)).toBeCloseTo(-P * 3 / 8, 9);
  });

  it('stays on its member: a distance past the end lands on the end', () => {
    modelStore.addPointLoadOnElement(m1, 1, P);
    whatIf.open();
    whatIf.setLoadAt(0, 99);
    settle();
    expect((modelStore.model.loads[0].data as { a: number }).a).toBeCloseTo(4, 12);
  });
});

describe('moving a nodal load to another node', () => {
  it('loads the new node and leaves the old one free', () => {
    modelStore.addNodalLoad(n2, 0, P);
    whatIf.open();
    expect(rz(solve(), n1)).toBeCloseTo(-P / 2, 9);
    whatIf.setLoadNode(0, n3);
    settle();
    const r = solve();
    expect(rz(r, n1)).toBeCloseTo(0, 9);
    expect(rz(r, n3)).toBeCloseTo(-P, 9);
  });
});

describe('moving a support to another node', () => {
  it('turns the beam into one with an overhang: the statics of the new span', () => {
    modelStore.addNodalLoad(n3, 0, P);
    whatIf.open();
    whatIf.setSupportNode(s3, n2);
    settle();
    expect([...modelStore.supports.values()].map((s) => s.nodeId).sort()).toEqual([n1, n2].sort());
    const r = solve();
    // Tip load P at 8 m, supports at 0 and 4 m: R₂ = 2P up, R₁ = P down.
    expect(rz(r, n2)).toBeCloseTo(-2 * P, 9);
    expect(rz(r, n1)).toBeCloseTo(P, 9);
  });

  it('never puts two supports on one node', () => {
    whatIf.open();
    whatIf.setSupportNode(s3, n1);
    settle();
    expect([...modelStore.supports.values()].map((s) => s.nodeId).sort()).toEqual([n1, n3].sort());
    expect(modelStore.supports.get(s1)?.nodeId).toBe(n1);
  });
});

it.each([0, 1e-13])('shows every solved quantity for a midspan load of %s', force => {
  modelStore.addNodalLoad(n2, 0, force);
  whatIf.open();
  resultsStore.setResults(solve());
  const html = render(WhatIfPanel).body;
  for (const key of ['delta', 'moment', 'shear', 'axial', 'reaction']) expect(html).toContain(`data-testid="whatif-resp-${key}"`);
  expect(html).toMatch(/class="wif-now[^"]*"[^>]*>0[.0]* kN/);
  if (force !== 0) expect(html).toMatch(/class="wif-now[^"]*"[^>]*>[1-9][^<]*E-\d+ kN/);
});

it('formats a response change with the active French percent convention', () => {
  const originalLocale = i18n.locale;
  try {
    setLocale('fr');
    modelStore.addNodalLoad(n2, 0, P);
    resultsStore.setResults(solve());
    whatIf.open();
    for (const factor of [1.015, 1.004, 0.996, 1.0004, 0.9996]) {
      whatIf.setLoadFactor(0, factor);
      settle();
      resultsStore.setResults(solve());
      const row = render(WhatIfPanel).body.match(/data-testid="whatif-resp-reaction"[\s\S]*?<\/tr>/)?.[0];
      const magnitude = new Intl.NumberFormat('fr', { style: 'percent', maximumFractionDigits: 1 }).format(Math.abs(factor - 1));
      const expected = Math.abs(factor - 1) < 0.0005 ? '&lt;0,1 %' : magnitude;
      expect(row?.replace(/&nbsp;|\u202f/g, ' ')).toContain(`${factor < 1 ? '▼' : '▲'} ${expected}`);
    }
  } finally {
    setLocale(originalLocale);
  }
});

describe('moving a node', () => {
  it('moves the members that meet it, and the change is gone on reset', () => {
    whatIf.open();
    whatIf.setNodeShift(n2, 1, 1.5);
    settle();
    expect(modelStore.nodes.get(n2)).toMatchObject({ x: 4, y: 1.5 });
    whatIf.setNodeShift(n2, 0, -1);
    settle();
    expect(modelStore.nodes.get(n2)).toMatchObject({ x: 3, y: 1.5 });
    expect(whatIf.changed).toBe(true);
    whatIf.reset();
    settle();
    expect(modelStore.nodes.get(n2)).toMatchObject({ x: 4, y: 0 });
    expect(whatIf.changed).toBe(false);
  });
});

describe('leaving', () => {
  it.each([['2d', false], ['3d', false], ['pro', false], ['pro', true]] as const)('keeps independent edits after a failed split and re-solves on exit in %s with live=%s', async (mode, live) => {
    uiStore.analysisMode = mode;
    uiStore.liveCalc = live;
    const run = vi.spyOn(calc, 'runLiveCalc').mockResolvedValue();
    const split = vi.spyOn(modelStore, 'splitMember').mockReturnValue(null);
    try {
      whatIf.open();
      whatIf.setMember(m2, 'e', 2);
      whatIf.setSupportAlong(s3, m1, 0.5);
      settle();
      expect(whatIf.active).toBe(true);
      expect(whatIf.memberFactors(m2).e).toBe(2);
      expect(whatIf.supportAlong[s3]).toBeUndefined();
      expect(modelStore.supports.get(s3)?.nodeId).toBe(n3);
      await whatIf.close();
      await vi.waitFor(() => expect(run).toHaveBeenCalledWith(mode, uiStore.axisConvention3D));
      expect(whatIf.active).toBe(false);
      expect(uiStore.liveCalc).toBe(live);
      expect(modelStore.supports.get(s3)?.nodeId).toBe(n3);
    } finally {
      run.mockRestore();
      split.mockRestore();
    }
  });

  it('puts back every load, support and node as they were', async () => {
    modelStore.addPointLoadOnElement(m1, 1, P);
    modelStore.addNodalLoad(n2, 0, 2 * P);
    whatIf.open();
    whatIf.setLoadAt(0, 2);
    whatIf.setLoadNode(1, n3);
    whatIf.setSupportNode(s3, n2);
    whatIf.setNodeShift(n2, 1, 1);
    settle();
    uiStore.liveCalc = true;
    await whatIf.close();
    expect((modelStore.model.loads[0].data as { a: number }).a).toBe(1);
    expect((modelStore.model.loads[1].data as { nodeId: number }).nodeId).toBe(n2);
    expect(modelStore.model.loads.map(magnitude)).toEqual([P, 2 * P]);
    expect(modelStore.supports.get(s3)?.nodeId).toBe(n3);
    expect(modelStore.nodes.get(n2)).toMatchObject({ x: 4, y: 0 });
  });
});

describe('the response the panel compares', () => {
  it('finds a span load\'s peak moment inside the member, not at its ends', () => {
    modelStore.addDistributedLoad(m1, -10);
    const r = solve();
    const m = response2D(r).moment;
    // q on the left half of an 8 m simple span: the shear is zero at x = R₁/q = 3 m, where M = R₁²/2q.
    const R1 = 10 * 4 * 6 / 8;
    expect(m).toBeCloseTo(R1 * R1 / (2 * 10), 6);
    const ends = Math.max(...r.elementForces.flatMap((ef) => [Math.abs(ef.mStart), Math.abs(ef.mEnd)]));
    expect(m).toBeGreaterThan(ends);
  });
});

describe('carrying a nodal load or a support along a member', () => {
  it('a nodal load anywhere along a member: R₁ = P(L − x)/L at x = 5 m', () => {
    modelStore.addNodalLoad(n2, 0, P);
    whatIf.open();
    whatIf.setLoadAlong(0, m2, 0.25);
    settle();
    const at = (modelStore.model.loads[0].data as { nodeId: number }).nodeId;
    expect(modelStore.nodes.get(at)).toMatchObject({ x: 5, y: 0 });
    const r = solve();
    expect(rz(r, n1)).toBeCloseTo(-P * 3 / 8, 9);
    expect(rz(r, n3)).toBeCloseTo(-P * 5 / 8, 9);
  });

  it('a support anywhere along a member: the beam gains an overhang where it was cut', () => {
    modelStore.addNodalLoad(n2, 0, P);
    whatIf.open();
    whatIf.setSupportAlong(s3, m1, 0.5);
    settle();
    const at = modelStore.supports.get(s3)!.nodeId;
    expect(modelStore.nodes.get(at)).toMatchObject({ x: 2, y: 0 });
    // Supports at 0 and 2 m, load at 4 m: R(2) = 2P up, R(0) = P down.
    const r = solve();
    expect(rz(r, at)).toBeCloseTo(-2 * P, 9);
    expect(rz(r, n1)).toBeCloseTo(P, 9);
  });

  it('choosing a node again takes it off the member, and leaving puts every member back whole', async () => {
    modelStore.addNodalLoad(n2, 0, P);
    const members = modelStore.elements.size;
    whatIf.open();
    whatIf.setLoadAlong(0, m1, 0.5);
    settle();
    expect(modelStore.elements.size).toBe(members + 1);
    whatIf.setLoadNode(0, n3);
    settle();
    expect(modelStore.elements.size).toBe(members);
    expect((modelStore.model.loads[0].data as { nodeId: number }).nodeId).toBe(n3);
    whatIf.setSupportAlong(s3, m1, 0.5);
    settle();
    uiStore.liveCalc = true;
    await whatIf.close();
    expect(modelStore.elements.size).toBe(members);
    expect(modelStore.supports.get(s3)?.nodeId).toBe(n3);
  });
});

describe('what the canvas shows', () => {
  it('loads drawn over the results while the session wants them, and the reader\'s own setting back on leaving', async () => {
    uiStore.showLoads = false;
    uiStore.hideLoadsWithDiagram = true;
    whatIf.open();
    expect(whatIf.loadsShown).toBe(false);
    whatIf.showLoads(true);
    expect(whatIf.loadsShown).toBe(true);
    expect(uiStore.hideLoadsWithDiagram).toBe(false);
    uiStore.liveCalc = true;
    await whatIf.close();
    expect(uiStore.showLoads).toBe(false);
    expect(uiStore.hideLoadsWithDiagram).toBe(true);
  });
});

for (const workspace of ['2d', '3d'] as const) {
  it(`preserves an out-of-member baseline station on entry, unrelated edits and reset in ${workspace}`, () => {
    uiStore.analysisMode = workspace;
    if (workspace === '2d') modelStore.addPointLoadOnElement(m1, 6, P);
    else modelStore.addPointLoadOnElement3D(m1, 6, 0, P);
    whatIf.open();
    settle();
    expect(modelStore.loads[0].data).toMatchObject({ a: 6 });
    whatIf.setNodeShift(n3, 0, 1);
    settle();
    expect(modelStore.loads[0].data).toMatchObject({ a: 6 });
    whatIf.setLoadAt(0, 2);
    settle();
    expect(modelStore.loads[0].data).toMatchObject({ a: 2 });
    whatIf.reset();
    settle();
    expect(modelStore.loads[0].data).toMatchObject({ a: 6 });
  });

  it(`returning placements to their original values clears changed in ${workspace}`, () => {
    uiStore.analysisMode = workspace;
    if (workspace === '2d') {
      modelStore.addPointLoadOnElement(m1, 1, P);
      modelStore.addNodalLoad(n2, 0, 2 * P);
    } else {
      modelStore.addPointLoadOnElement3D(m1, 1, 0, P);
      modelStore.addNodalLoad3D(n2, 0, 0, 2 * P, 0, 0, 0);
    }
    whatIf.open();
    const baseline = { ...modelStore.elements.get(m1)!.releaseI };
    const support = modelStore.supports.get(s1)!.type;
    for (const [away, back] of [
      [() => { whatIf.setLoadAt(0, 2); settle(); expect(modelStore.loads[0].data).toMatchObject({ a: 2 }); },
        () => { whatIf.setLoadAt(0, 1); settle(); expect(modelStore.loads[0].data).toMatchObject({ a: 1 }); }],
      [() => { whatIf.setLoadNode(1, n3); settle(); expect(modelStore.loads[1].data).toMatchObject({ nodeId: n3 }); },
        () => { whatIf.setLoadNode(1, n2); settle(); expect(modelStore.loads[1].data).toMatchObject({ nodeId: n2 }); }],
      [() => whatIf.setRelease(m1, 'i', { ...baseline, my: !baseline.my }), () => whatIf.setRelease(m1, 'i', baseline)],
      [() => whatIf.setSupportAlong(s1, m1, 0.5), () => whatIf.setSupportNode(s1, n1)],
      [() => whatIf.setSupportType(s1, workspace === '2d' ? 'fixed' : 'fixed3d'), () => whatIf.setSupportType(s1, support)],
    ]) {
      away(); settle();
      expect(whatIf.changed).toBe(true);
      back(); settle();
      expect(whatIf.changed).toBe(false);
    }
  });

  it(`shows loads when the diagram is off in ${workspace}`, () => {
    uiStore.analysisMode = workspace;
    uiStore.showLoads = uiStore.showLoads3D = true;
    uiStore.hideLoadsWithDiagram = true;
    expect(whatIf.loadsShown).toBe(true);
  });

  it(`applies support destinations together in ${workspace}`, () => {
    uiStore.analysisMode = workspace;
    whatIf.open();
    whatIf.setSupportNode(s3, n2);
    settle();
    whatIf.setSupportNode(s1, n3);
    settle();
    expect(modelStore.supports.get(s1)?.nodeId).toBe(n3);
    expect(modelStore.supports.get(s3)?.nodeId).toBe(n2);
  });

  it(`relocates an untouched point load after shortening its member in ${workspace}`, () => {
    uiStore.analysisMode = workspace;
    if (workspace === '2d') modelStore.addPointLoadOnElement(m1, 3, P);
    else modelStore.addLoadEntry({ type: 'pointOnElement3d', data: { id: 1, elementId: m1, a: 3, py: 0, pz: P } });
    whatIf.open();
    whatIf.setNodeShift(n2, 0, -2);
    settle();
    expect(modelStore.loads[0].data).toMatchObject({ a: 2 });
  });

  it(`keeps the last valid support location on an occupied destination in ${workspace}`, () => {
    uiStore.analysisMode = workspace;
    whatIf.open();
    whatIf.setSupportNode(s3, n2);
    settle();
    const toast = vi.spyOn(uiStore, 'toast');
    onTestFinished(() => toast.mockRestore());
    whatIf.setSupportNode(s1, n2);
    settle();
    expect(toast).toHaveBeenCalledTimes(1);
    const [message] = toast.mock.calls[0];
    expect(message).toMatch(/\S/);
    expect(uiStore.toasts.some((n) => n.message === message), 'the notice is on screen').toBe(true);
    expect(modelStore.supports.get(s1)?.nodeId).toBe(n1);
    expect(modelStore.supports.get(s3)?.nodeId).toBe(n2);
  });

  for (const t of [0, 1e-9, 1 - 1e-9, 1]) {
    it(`refuses an unsplittable station ${t} in ${workspace}`, () => {
      uiStore.analysisMode = workspace;
      whatIf.open();
      const toast = vi.spyOn(uiStore, 'toast');
      onTestFinished(() => toast.mockRestore());
      whatIf.setSupportAlong(s3, m1, t);
      settle();
      expect(toast).toHaveBeenCalledTimes(1);
      const [message] = toast.mock.calls[0];
      expect(message).toMatch(/\S/);
      expect(uiStore.toasts.some((n) => n.message === message), 'the notice is on screen').toBe(true);
      expect(modelStore.elements.size).toBe(2);
      expect(modelStore.supports.get(s3)?.nodeId).toBe(n3);
    });
  }

  for (const t of [2e-9, 0.01, 0.5, 0.99, 1 - 2e-9]) {
    it(`keeps disconnected nodes separate at station ${t} in ${workspace}`, () => {
      uiStore.analysisMode = workspace;
      const x = t * 4;
      const nearby = modelStore.addNode(x, 0.005);
      modelStore.addElement(nearby, modelStore.addNode(x + 4, 0.005));
      if (workspace === '2d') modelStore.addNodalLoad(n2, 0, P);
      else modelStore.addNodalLoad3D(n2, 0, 0, P, 0, 0, 0);
      whatIf.open();
      whatIf.setLoadAlong(0, m1, t);
      whatIf.setSupportAlong(s3, m1, t);
      settle();
      const cut = modelStore.elements.get(m1)!.nodeJ;
      expect(cut).not.toBe(nearby);
      expect(modelStore.nodes.get(cut)).toMatchObject({ x, y: 0 });
      expect(modelStore.loads[0].data).toMatchObject({ nodeId: cut });
      expect(modelStore.supports.get(s3)?.nodeId).toBe(cut);
    });
  }
}

it('identifies the node and the member load components in the current units', () => {
  modelStore.addNodalLoad3D(n2, 2, 0, 0, 0, 0, 0);
  modelStore.addDistributedLoad3D(m1, 3, 4, 5, 6);
  expect(loadLabel(modelStore.loads[0], 0)).toContain(`(N${n2})`);
  const before = uiStore.unitSystem;
  try {
    uiStore.unitSystem = 'SI';
    expect(loadLabel(modelStore.loads[1], 1)).toBe(`qy=3.00→4.00 kN/m, qz=5.00→6.00 kN/m (B${m1})`);
    uiStore.unitSystem = 'Imperial';
    expect(loadLabel(modelStore.loads[1], 1)).toBe(`qy=0.2056→0.2741 kip/ft, qz=0.3426→0.4111 kip/ft (B${m1})`);
  } finally {
    uiStore.unitSystem = before;
  }
});

it('summarizes the transverse resultants of a space cantilever', () => {
  modelStore.clear();
  uiStore.analysisMode = '3d';
  const fixed = modelStore.addNode(0, 0, 0);
  const tip = modelStore.addNode(4, 0, 0);
  modelStore.addElement(fixed, tip);
  modelStore.addSupport(fixed, 'fixed3d');
  modelStore.addNodalLoad3D(tip, 0, 3, 4, 0, 0, 0);
  const result = modelStore.solve3D();
  if (!result || typeof result === 'string') throw new Error(String(result));
  const shown = response3D(result);
  expect(shown.shear).toBeCloseTo(Math.hypot(3, 4), 9);
  expect(shown.moment).toBeCloseTo(4 * Math.hypot(3, 4), 9);
  expect(shown.reaction).toBeCloseTo(Math.hypot(3, 4), 9);
  const member = { ...result.elementForces[0], length: 1, myStart: 1 - 0.25 ** 2, mzStart: 1 - 0.75 ** 2,
    vzStart: 0.5, vyStart: -1.5, qZI: -2, qZJ: -2, qYI: 2, qYJ: 2 };
  const peak = Math.SQRT2 * (1 - 0.25 ** 2);
  expect(response3D({ ...result, elementForces: [member] }).moment).toBeCloseTo(peak, 12);
  const constant = { ...member, vyStart: 0, vzStart: 0, qYI: 0, qYJ: 0, qZI: 0, qZJ: 0, myStart: 10, mzStart: 10 };
  const pair = { ...constant, combined: { method: 'abs' as const, parts: [constant, { ...constant, mzStart: -10 }] } };
  resultsStore.setResults3D(result);
  whatIf.open();
  resultsStore.setResults3D({ ...result, elementForces: [pair] });
  expect(response3D(resultsStore.results3D!).moment).toBeCloseTo(Math.hypot(20, 20), 12);
  const shearCase = { ...constant, vyStart: 10, vzStart: 10 };
  const shearPair = { ...shearCase, combined: { method: 'abs' as const, parts: [shearCase, { ...shearCase, vzStart: -10 }] } };
  resultsStore.setResults3D({ ...result, elementForces: [shearPair] });
  expect(response3D(resultsStore.results3D!).shear).toBeCloseTo(Math.hypot(20, 20), 12);
  const html = render(WhatIfPanel).body;
  expect(html).toMatch(/Upper bound on resultant bending moment/);
  expect(html).toMatch(/Upper bound on resultant shear/);
  const momentRow = html.split('data-testid="whatif-resp-moment"')[1].split('</tr>')[0];
  expect(momentRow).toMatch(/resultant bending moment/i);
  expect(momentRow).not.toMatch(/[▲▼]/);
  for (const method of ['abs', 'srss'] as const) {
    const combined = { ...member, combined: { method, parts: [member, member] } };
    expect(response3D({ ...result, elementForces: [combined] }).moment)
      .toBeCloseTo((method === 'abs' ? 2 : Math.SQRT2) * peak, 12);
    const piece = { ...member, pieces: [{ x0: 0, x1: member.length, sectionId: 1, forces: combined }] };
    for (const ef of [combined, piece]) expect.soft(response3D({ ...result, elementForces: [ef] }).componentEnvelopeBound, method).toBe(true);
    const nested = { ...member, combined: { method, parts: [member, combined] } };
    const bounds = response3D({ ...result, elementForces: [nested] });
    for (const key of ['moment', 'shear'] as const) {
      expect(Number.isFinite(bounds[key])).toBe(true);
      const exact = response3D({ ...result, elementForces: [member] })[key];
      expect(bounds[key]).toBeGreaterThanOrEqual(exact * (method === 'abs' ? 3 : Math.sqrt(3)));
      for (const forces of [[nested, constant], [constant, nested]]) {
        const mixed = response3D({ ...result, elementForces: forces });
        expect(mixed[key]).toBe(Math.max(bounds[key], response3D({ ...result, elementForces: [constant] })[key]));
        expect(mixed.componentEnvelopeBound).toBe(true);
      }
    }
  }
});

it('labels the zero maximum nodal displacement of a loaded single span', async () => {
  await modelStore.loadExample('simply-supported');
  whatIf.open();
  const result = solve();
  expect(result.elementForces).toHaveLength(1);
  expect(response2D(result).moment).toBeGreaterThan(0);
  expect(response2D(result).delta).toBe(0);
  resultsStore.setResults(result);
  expect(render(WhatIfPanel).body).toMatch(/nodal/i);
});

it('labels the zero maximum nodal displacement of a loaded space span', () => {
  modelStore.clear();
  uiStore.analysisMode = '3d';
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
  const member = modelStore.addElement(a, b);
  modelStore.addSupport(a, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } });
  modelStore.addSupport(b, 'custom3d', undefined, { dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false } });
  modelStore.addDistributedLoad3D(member, 0, 0, -2, -2);
  whatIf.open();
  const result = modelStore.solve3D();
  if (!result || typeof result === 'string') throw new Error(String(result));
  resultsStore.setResults3D(result);
  expect(response3D(result).moment).toBeCloseTo(2 * 4 ** 2 / 8, 10);
  expect(response3D(result).delta).toBe(0);
  expect(render(WhatIfPanel).body).toMatch(/nodal/i);
});

it('shows a nonzero displacement at two fixed display decimals', () => {
  modelStore.addNodalLoad(n2, 0, -1e-8);
  whatIf.open();
  resultsStore.setResults(solve());
  displayUnits.setDecimals('displacement', 2);
  try {
    expect(render(WhatIfPanel).body.match(/data-testid="whatif-resp-delta"[\s\S]*?<td class="wif-now[^>]*>(.*?)<\/td>/)?.[1]).toMatch(/E-/i);
  } finally {
    displayUnits.setDecimals('displacement', null);
  }
});

it('reads vertical displacement from a legacy plane result', () => {
  modelStore.addNodalLoad(n2, 0, P);
  const result = solve();
  expect(response2D({ ...result, displacements: [{ nodeId: n2, ux: 3, uy: 4, ry: 0 }] as never }).delta).toBe(5);
});

it('compares only the selected case or combination to its original response', () => {
  modelStore.addNodalLoad(n2, 0, P);
  const result = solve();
  const alternate = { ...result, reactions: [] };
  const combination = { ...result, displacements: [] };
  resultsStore.setCombinationResults(new Map([[1, result], [2, alternate]]), new Map([[1, combination]]), null);
  resultsStore.activeCaseId = 1;
  whatIf.open();
  expect(whatIf.reference).toEqual(response2D(result));
  resultsStore.activeComboId = 1;
  resultsStore.activeView = 'combo';
  expect(resultsStore.results).toEqual(combination);
  expect(whatIf.reference).toBeNull();
  resultsStore.activeCaseId = 2;
  expect(resultsStore.results).toEqual(alternate);
  expect(whatIf.reference).toBeNull();
  resultsStore.activeCaseId = 1;
  expect(whatIf.reference).toEqual(response2D(result));
});

it('identifies each thermal load by member and signed uniform change and gradient', () => {
  modelStore.addThermalLoad(m1, 10, -4);
  modelStore.addThermalLoad(m2, -10, 4);
  modelStore.loads.forEach((load, i) => {
    const label = loadLabel(load, i);
    if (load.type !== 'thermal') throw Error('Expected a thermal load');
    const d = load.data;
    expect(label).toContain('B' + d.elementId);
    expect(label).toContain('ΔT=' + d.dtUniform);
    expect(label).toContain('ΔTg=' + d.dtGradient);
  });
});

it.each(['2d', '3d'] as const)('edits original members across a moving split in %s', mode => {
  uiStore.analysisMode = mode;
  if (mode === '2d') modelStore.addNodalLoad(n2, 0, P);
  else modelStore.addNodalLoad3D(n2, 0, 0, P, 0, 0, 0);
  whatIf.open();
  const originalE = modelStore.materials.get(modelStore.elements.get(m1)!.materialId)!.e;
  whatIf.setMember(m1, 'e', 2);
  whatIf.setRelease(m1, 'j', { my: true, mz: false, t: false });
  for (const station of [0.35, 0.65]) {
    whatIf.setLoadAlong(0, m1, station);
    settle();
    const segments = [...modelStore.elements.values()].filter(e => e.id !== m2);
    expect(segments).toHaveLength(2);
    for (const segment of segments) {
      expect(modelStore.materials.get(segment.materialId)!.e).toBe(2 * originalE);
      expect(!!segment.releaseI.my).toBe(false);
      expect(!!segment.releaseJ.my).toBe(segment.nodeJ === n2);
    }
    expect(segments[0].materialId).toBe(segments[1].materialId);
    expect(segments.find(e => e.nodeJ === n2)?.releaseJ.my).toBe(true);
    const html = render(WhatIfMembers).body;
    expect(html).toContain('data-testid="whatif-member-' + m1 + '"');
    expect(html).not.toContain('data-testid="whatif-member-' + segments.find(e => e.id !== m1)!.id + '"');
  }
});

it('leaves the verified model untouched throughout an unedited session', async () => {
  const version = modelStore.modelVersion;
  whatIf.open();
  settle();
  expect.soft(modelStore.modelVersion).toBe(version);
  await whatIf.close();
  expect(modelStore.modelVersion).toBe(version);
});

it.each([['xy', 3, 0, 4], ['xz', 3, 4, 0], ['yz', 4, 3, 0]] as const)('uses the projected member length when placing a point load in %s', (plane, x, y, z) => {
  const originalPlane = uiStore.drawPlane2D;
  uiStore.drawPlane2D = plane;
  try {
    modelStore.updateNode(n2, x, y, z);
    modelStore.addPointLoadOnElement(m1, 1, P);
    whatIf.open();
    whatIf.setLoadAt(0, 5);
    settle();
    expect(modelStore.loads[0]).toMatchObject({ type: 'pointOnElement', data: { a: 3 } });
  } finally {
    uiStore.drawPlane2D = originalPlane;
  }
});

it.each(['2d', '3d'] as const)('binds a nodal destination to its split station in %s', mode => {
  uiStore.analysisMode = mode;
  if (mode === '2d') modelStore.addNodalLoad(n2, 0, P);
  else modelStore.addNodalLoad3D(n2, 0, 0, P, 0, 0, 0);
  const type = mode === '2d' ? 'nodal' : 'nodal3d';
  whatIf.open();
  whatIf.setSupportAlong(s1, m1, 0.5);
  settle();
  const split = modelStore.supports.get(s1)!.nodeId;
  expect(modelStore.elements.get(m1)!.nodeJ).toBe(split);
  expect(modelStore.nodes.get(split)).toMatchObject({ x: 2, y: 0 });
  whatIf.setLoadNode(0, split);
  settle();
  expect(modelStore.loads[0]).toMatchObject({ type, data: { nodeId: split } });
  whatIf.setSupportNode(s3, split);
  settle();
  expect(whatIf.active).toBe(true);
  expect(modelStore.supports.get(s3)!.nodeId).toBe(n3);
  whatIf.setLoadNode(0, 99999);
  settle();
  expect(modelStore.supports.get(s1)!.nodeId).toBe(split);
  expect(modelStore.loads[0]).toMatchObject({ type, data: { nodeId: split } });
});

it('requires the plane and self weight of the original solve', () => {
  modelStore.addNodalLoad(n2, 0, P);
  resultsStore.setResults(solve());
  whatIf.open();
  const plane = uiStore.drawPlane2D, weight = uiStore.includeSelfWeight;
  try {
    uiStore.includeSelfWeight = !weight;
    expect.soft(whatIf.reference).toBeNull();
    uiStore.includeSelfWeight = weight;
    uiStore.drawPlane2D = plane === 'xy' ? 'xz' : 'xy';
    expect(whatIf.reference).toBeNull();
  } finally {
    uiStore.drawPlane2D = plane;
    uiStore.includeSelfWeight = weight;
  }
});

it('reports temperature differences in the selected unit system', () => {
  const units = uiStore.unitSystem;
  try {
    uiStore.unitSystem = 'Imperial';
    modelStore.addThermalLoad(m1, 10, -5);
    expect(loadLabel(modelStore.loads[0], 0)).toMatch(/18(?:\.0+)? °F/);
    expect(loadLabel(modelStore.loads[0], 0)).toMatch(/-9(?:\.0+)? °F/);
  } finally {
    uiStore.unitSystem = units;
  }
});

it.each(['xz', 'yz'] as const)('moves the projected endpoint and clamps the point load on the %s analysis plane', plane => {
  const savedPlane = uiStore.drawPlane2D;
  uiStore.drawPlane2D = plane;
  try {
    modelStore.updateNode(n2, plane === 'xz' ? 0 : 3, plane === 'xz' ? 3 : 0, 4);
    modelStore.addPointLoadOnElement(m1, 4, P);
    whatIf.open();
    whatIf.setNodeShift(n2, 1, -2);
    settle();
    expect(modelStore.nodes.get(n2)?.z).toBe(2);
    expect(modelStore.loads[0]).toMatchObject({ data: { a: 2 } });
  } finally {
    uiStore.drawPlane2D = savedPlane;
  }
});

it('drops dependent support moves if a failed cut restores an occupied node', () => {
  whatIf.open();
  whatIf.setSupportAlong(s1, m1, 0.5);
  whatIf.setSupportNode(s3, n1);
  whatIf.setMember(m2, 'e', 2);
  const split = vi.spyOn(modelStore, 'splitMember').mockImplementationOnce(() => { throw new Error('unavailable cut'); });
  try {
    settle();
    expect(whatIf.active).toBe(true);
    expect(modelStore.supports.get(s1)?.nodeId).toBe(n1);
    expect(modelStore.supports.get(s3)?.nodeId).toBe(n3);
    expect(whatIf.supportNode[s3]).toBeUndefined();
    expect(whatIf.memberFactors(m2).e).toBe(2);
  } finally {
    split.mockRestore();
  }
});

it.each(['2d', '3d'] as const)('scales the listed section properties for global and individual edits in %s', mode => {
  uiStore.analysisMode = mode;
  const props = { a: 0.12, iy: 0.003, iz: 0.001, j: 0.0002 };
  const section = modelStore.addSection({ name: 'Explicit properties', ...props });
  for (const id of [m1, m2]) modelStore.updateElementSection(id, section);
  whatIf.open();
  expect.soft(render(WhatIfMembers).body).toContain(mode === '3d' ? 'Iy, Iz' : 'Iy');
  whatIf.setAll('iy', 2);
  whatIf.setMember(m1, 'iy', 1.5);
  settle();
  for (const [id, factor] of [[m1, 3], [m2, 2]]) {
    const sec = modelStore.sections.get(modelStore.elements.get(id)!.sectionId)!;
    expect(sec.a).toBe(props.a);
    expect(sec.iy).toBeCloseTo(props.iy * factor, 14);
    expect(sec.iz).toBeCloseTo(props.iz * (mode === '3d' ? factor : 1), 14);
    expect(sec.j).toBeCloseTo(props.j, 14);
  }
});

it('names a legacy member moment when the stored primary component is zero', () => {
  const data = { id: 1, elementId: m1, a: 1, p: 0, my: 0, mz: 6 };
  const label = (my: number, mz: number) => loadLabel({ type: 'pointOnElement', data: { ...data, my, mz } }, 0);
  expect(label(0, 6)).toBe(label(6, 0));
  expect(label(0, 6)).toContain(unitQ('moment'));
  expect(label(0, 0)).toContain(unitQ('force'));
});

it('names imposed translations and rotations in display units', () => {
  const label = loadLabel({ type: 'displacement3d', data: { id: 1, nodeId: 7, dx: 0.03, drx: 0.02 } }, 0);
  expect(label).toContain(fmtQ(0.03, 'displacement') + ' ' + unitQ('displacement'));
  expect(label).toContain(fmtQ(0.02, 'rotation') + ' ' + unitQ('rotation'));
});

it.each([undefined, 'plate'] as const)('identifies both temperature terms on shell %s', on => {
  const label = loadLabel({ type: 'thermalQuad3d', data: { id: 1, quadId: 7, on, dtUniform: 10, dtGradient: -4 } }, 0);
  expect(label).toContain('ΔT=' + fmtQ(10, 'temperatureDelta'));
  expect(label).toContain('ΔTg=' + fmtQ(-4, 'temperatureDelta'));
});

it.each(['linear', 'second-order'] as const)('scales spatial cantilever bending while preserving its %s twist', async analysis => {
  const { solvePDelta3D } = await import('../../engine/wasm-solver');
  modelStore.clear();
  uiStore.analysisMode = '3d';
  const root = modelStore.addNode(0, 0, 0);
  const tip = modelStore.addNode(4, 0, 0);
  const member = modelStore.addElement(root, tip);
  const section = modelStore.addSection({ name: 'Cantilever', a: 0.12, iy: 0.003, iz: 0.001, j: 0.0002 });
  modelStore.updateElementSection(member, section);
  modelStore.addSupport(root, 'fixed3d');
  modelStore.addNodalLoad3D(tip, 0, 2, 3, 5, 0, 0);
  const response = () => {
    let result: AnalysisResults3D | string | null;
    if (analysis === 'linear') result = modelStore.solve3D();
    else {
      const solved = solvePDelta3D(modelStore.buildSolverInput3D()!);
      expect(solved.converged).toBe(true);
      result = solved.results;
    }
    if (!result || typeof result === 'string') throw Error(String(result));
    return result.displacements.find(d => d.nodeId === tip)!;
  };
  const before = response();
  whatIf.open();
  whatIf.setMember(member, 'iy', 2);
  settle();
  const after = response();
  for (const component of ['uy', 'uz', 'rx'] as const) {
    expect(Math.abs(before[component])).toBeGreaterThan(0);
    expect(after[component] / before[component]).toBeCloseTo(component === 'rx' ? 1 : 0.5, 10);
  }
});

it.each(['2d', '3d'] as const)('lists the live joints of supports before Explore captures its %s baseline', async mode => {
  uiStore.analysisMode = mode;
  const { default: Supports } = await import('../../../components/whatif/WhatIfSupports.svelte');
  const picker = render(Supports).body.split('data-testid="whatif-supportnode-' + s1 + '"')[1].split('</select>')[0];
  expect(picker).toContain('value="n:' + n1 + '"');
  expect(picker).toContain('value="n:' + n2 + '"');
  expect(picker).not.toContain('value="n:' + n3 + '"');
});

it.each(['2d', '3d'] as const)('rejects a split resolving to an occupied support joint in %s', mode => {
  uiStore.analysisMode = mode;
  const at = modelStore.addNode(2, 0);
  modelStore.addSupport(at, 'pinned');
  const splitMember = modelStore.splitMember.bind(modelStore);
  const reuse = vi.spyOn(modelStore, 'splitMember').mockImplementation((id, stations, options) =>
    splitMember(id, stations, { ...options, reuseNodeTol: 0.01 }));
  try {
    whatIf.open();
    whatIf.setSupportAlong(s1, m1, 0.5);
    settle();
    expect(modelStore.supports.get(s1)?.nodeId).toBe(n1);
    expect(modelStore.elements.size).toBe(2);
    expect(whatIf.supportAlong[s1]).toBeUndefined();
    whatIf.setSupportAlong(s1, m1, 0.25);
    settle();
    expect(modelStore.nodes.get(modelStore.supports.get(s1)!.nodeId)?.x).toBe(1);
  } finally {
    reuse.mockRestore();
  }
});

it.each(['2d','3d'] as const)('known wrong result: #2491 failed splits preserve accepted nodal placements in %s', mode => {
  uiStore.analysisMode = mode;
  if (mode === '3d') modelStore.addNodalLoad3D(n3, 0, 0, P, 0, 0, 0);
  else modelStore.addNodalLoad(n3, 0, P);
  whatIf.open();
  whatIf.setLoadNode(0, n2);
  whatIf.setSupportNode(s3, n2);
  settle();
  const split = vi.spyOn(modelStore, 'splitMember').mockReturnValue(null);
  try {
    whatIf.setLoadAlong(0, m1, 0.5);
    whatIf.setSupportAlong(s3, m1, 0.5);
    settle();
    expect(split).toHaveBeenCalled();
    expect.soft(modelStore.loads[0]).toMatchObject({ data: { nodeId: n2 } });
    expect(modelStore.supports.get(s3)?.nodeId).toBe(n2);
  } finally { split.mockRestore(); }
});

it.each(['2d','3d'] as const)('known wrong result: #2491 an unknown reaction prevents a peak in %s', mode => {
  const reaction = (v: number) => ({ rx: v, rz: 0, fx: v, fy: 0, fz: 0 });
  const response = mode === '2d' ? response2D : response3D;
  for (const invalid of [NaN, Infinity]) {
    const result = { reactions: [reaction(12), reaction(invalid)], displacements: [], elementForces: [] };
    const unavailable = response(result as never).reaction;
    expect(unavailable).toBeNaN();
    expect(percentChange(12, unavailable)).toBeNull();
    expect(response({ ...result, reactions: [reaction(12)] } as never).reaction).toBe(12);
  }
});

it('known wrong result: #2491 named envelopes with the same label keep distinct Explore references', async () => {
  const { computeEnvelope3D } = await import('../../engine/wasm-solver');
  uiStore.analysisMode = '3d';
  const r = { displacements: [], reactions: [], elementForces: [] };
  const base = computeEnvelope3D([r])!;
  resultsStore.setCombinationResults3D(new Map(), new Map([[1,r],[2,r]]), base);
  resultsStore.activeView = 'envelope';
  const show = (id: number, comboIds: number[]) => resultsStore.viewEnvelope3D(computeEnvelope3D([r]), 'Same', { id, comboIds });
  show(1, [1]);
  whatIf.open();
  expect(whatIf.reference).not.toBeNull();
  for (const [id, combos] of [[2,[1]], [1,[2]]] as const) {
    show(id, [...combos]);
    expect.soft(whatIf.reference).toBeNull();
  }
  resultsStore.viewEnvelope3D(null);
  expect.soft(whatIf.reference).toBeNull();
  show(1,[1]);
  expect(whatIf.reference).not.toBeNull();
});

it('known wrong result: #2491 the unchanged moving position and envelope supply their own reference', () => {
  uiStore.analysisMode = '2d';
  const position = (ux: number) => ({ displacements: [n1, n2, n3].map(nodeId => ({ nodeId, ux: nodeId === n1 ? ux : 0, uz: 0 })), reactions: [], elementForces: [] });
  const positions = [3, 5].map((v, i) => ({ refPosition: i, results: position(v) }));
  resultsStore.setMovingLoadEnvelope({ elements: new Map(), positions, fullEnvelope: { maxAbsResults: position(8) }, train: {}, path: [] } as never);
  whatIf.open();
  resultsStore.movingLoadShowEnvelope = false;
  for (const i of [0, 1, 0]) {
    resultsStore.activeMovingLoadPosition = i;
    whatIf.captureReference();
    expect.soft(whatIf.reference?.delta).toBe(positions[i].results.displacements[0].ux);
  }
  resultsStore.movingLoadShowEnvelope = true;
  whatIf.captureReference();
  expect(whatIf.reference?.delta).toBe(8);
});

it.each(['2d', '3d'] as const)('known wrong result: #2491 a missing member cannot supply a whole-model peak in %s', mode => {
  uiStore.analysisMode = mode;
  const force = { elementId: m1, length: 4, nStart: 3, nEnd: 3, vStart: 0, vEnd: 0, mStart: 0, mEnd: 0,
    vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, myStart: 0, myEnd: 0, mzStart: 0, mzEnd: 0, tStart: 0, tEnd: 0 };
  for (const complete of [false, true]) {
    const elementForces = complete ? [force, { ...force, elementId: m2 }] : [force];
    const result = { displacements: [], reactions: [], elementForces };
    if (mode === '2d') resultsStore.setResults(result as never);
    else resultsStore.setResults3D(result as never);
    whatIf.open();
    for (const k of ['moment','shear','axial'] as const) {
      if (complete) expect(whatIf.reference?.[k]).toBe(k === 'axial' ? 3 : 0);
      else expect.soft(whatIf.reference?.[k]).toBeNaN();
    }
    whatIf.abandon();
  }
});

it('known wrong result: #2491 renders the node editor for a large mesh', async () => {
  const { default: Nodes } = await import('../../../components/whatif/WhatIfNodes.svelte');
  whatIf.open();
  const snap = whatIf.baseline!;
  const nodes: typeof snap.nodes = Array.from({ length: 150000 }, (_, i) => [i + 1, { id: i + 1, x: i, y: 0, z: 0 }]);
  const get = vi.spyOn(whatIf, 'baseline', 'get').mockReturnValue({ ...snap, nodes });
  try {
    expect(nodeEditorReach(nodes.map(([, n]) => n))).toBe((nodes.length - 1) / 2);
    expect(nodeEditorReach([])).toBe(1);
    uiStore.selectNode(n1);
    expect(render(Nodes).body).toContain('data-testid="whatif-node-' + n1 + '"');
  } finally { get.mockRestore(); }
});

it.each(['2d', '3d'] as const)('known wrong result: #2491 Explore withholds only the incomplete node or support peak in %s', mode => {
  uiStore.analysisMode = mode;
  const publish = (nodes: number[], supports: number[]) => {
    const r = {
      elementForces: [],
      displacements: nodes.map(nodeId => ({ nodeId, ux: nodeId === n2 ? 7 : 0, uy: 0, uz: 0 })),
      reactions: supports.map(nodeId => ({ nodeId, fx: 0, fy: 0, fz: 0, rx: nodeId === n3 ? 9 : 0, rz: 0 })),
    };
    for (const row of r.reactions) row.fx = row.rx;
    if (mode === '2d') resultsStore.setResults(r as never);
    else resultsStore.setResults3D(r as never);
    return whatIf.screenResponse()!;
  };
  whatIf.open();
  const all = [n1, n2, n3], supports = [n1, n3];
  expect(publish(all, supports)).toMatchObject({ delta: 7, reaction: 9 });
  for (const remaining of [[n1], []]) {
    expect.soft(publish(remaining, supports)).toMatchObject({ delta: NaN, reaction: 9 });
    expect.soft(publish(all, remaining)).toMatchObject({ delta: 7, reaction: NaN });
  }
});

it('known wrong result: #2491 distinguishes a component envelope bound from a simultaneous resultant', async () => {
  const { computeEnvelope } = await import('../../engine/wasm-solver');
  modelStore.addNodalLoad(n2, 0, P);
  const base = solve();
  const cases = [true, false].map(horizontal => ({
    ...base,
    displacements: base.displacements.map(d => ({ ...d, ux: horizontal ? 10 : 0, uz: horizontal ? 0 : 10 })),
    reactions: base.reactions.map(r => ({ ...r, rx: horizontal ? 10 : 0, rz: horizontal ? 0 : 10 })),
  }));
  resultsStore.setCombinationResults(new Map(), new Map(), computeEnvelope(cases));
  resultsStore.activeView = 'envelope';
  whatIf.open();
  const html = render(WhatIfPanel).body;
  for (const key of ['delta', 'reaction']) expect(html.match(new RegExp('data-testid="whatif-resp-' + key + '"[^>]*>([\\s\\S]*?)</tr>'))?.[1]).toMatch(/bound|≤/i);
});

it('known wrong result: #2491 formats small signed thermal strains in French', () => {
  const locale = i18n.locale;
  try {
    setLocale('fr');
    for (const strain of [-0.001, 1.25e-12]) {
      const label = loadLabel({ type: 'thermal', data: { id: 1, elementId: m1, dtUniform: 0, dtGradient: 0, strain } }, 0);
      expect(label).toContain(new Intl.NumberFormat('fr', { maximumSignificantDigits: 17 }).format(strain));
    }
  } finally { setLocale(locale); }
});

it.each(['2d', '3d'] as const)('review #2491 preserves accepted supports at a crossing in %s', mode => {
  uiStore.analysisMode = mode;
  const low = modelStore.addNode(2, -2), high = modelStore.addNode(2, 2);
  const cross = modelStore.addElement(low, high);
  const original = modelStore.splitMember.bind(modelStore);
  const reuse = vi.spyOn(modelStore, 'splitMember').mockImplementation((id, stations, options) =>
    original(id, stations, { ...options, reuseNodeTol: 0.01 }));
  try {
    whatIf.open();
    whatIf.setSupportAlong(s3, cross, 0.5);
    settle();
    const accepted = modelStore.supports.get(s3)!.nodeId;
    expect(accepted).not.toBe(n3);
    expect(modelStore.nodes.get(accepted)).toMatchObject({ x: 2, y: 0 });
    whatIf.setSupportAlong(s1, m1, 0.5);
    settle();
    expect(modelStore.supports.get(s1)?.nodeId).toBe(n1);
    expect(modelStore.supports.get(s3)?.nodeId).toBe(accepted);
    whatIf.setSupportAlong(s1, m1, 0.25);
    settle();
    expect(modelStore.nodes.get(modelStore.supports.get(s1)!.nodeId)?.x).toBe(1);
  } finally { reuse.mockRestore(); }
});

describe.each([['identical', [P, P]], ['distinct', [P, 2 * P]]] as const)('with %s loads at the node', (_, forces) => {
  it.each(['2d', '3d'] as const)('review #2491 explicit destinations follow a reused baseline node in %s', mode => {
    uiStore.analysisMode = mode;
    const joint = modelStore.addNode(2, 0);
    const type = mode === '3d' ? 'nodal3d' : 'nodal';
    for (const force of forces) {
      if (mode === '3d') modelStore.addNodalLoad3D(n2, 0, 0, force, 0, 0, 0);
      else modelStore.addNodalLoad(n2, 0, force);
    }
    const ids = modelStore.loads.map(l => l.data.id);
    expect(new Set(ids).size).toBe(2);
    const original = modelStore.splitMember.bind(modelStore);
    const reuse = vi.spyOn(modelStore, 'splitMember').mockImplementation((id, stations, options) =>
      original(id, stations, { ...options, reuseNodeTol: 0.01 }));
    try {
      whatIf.open();
      whatIf.setLoadAlong(0, m1, 0.5);
      settle();
      expect(modelStore.loads[0]).toMatchObject({ data: { nodeId: joint } });
      const first = structuredClone(modelStore.loads[0]);
      whatIf.setSupportNode(s1, joint);
      whatIf.setLoadNode(1, joint);
      settle();
      expect(modelStore.loads[0]).toEqual(first);
      expect(modelStore.loads[1]).toMatchObject({ type, data: { id: ids[1], nodeId: joint } });
      whatIf.setNodeShift(joint, 0, 1);
      settle();
      const midpoint = modelStore.elements.get(m1)!.nodeJ;
      expect(midpoint).not.toBe(joint);
      expect(modelStore.nodes.get(midpoint)).toMatchObject({ x: 2, y: 0 });
      expect(modelStore.loads[0]).toMatchObject({ type, data: { id: ids[0], nodeId: midpoint } });
      expect.soft(modelStore.loads[1]).toMatchObject({ type, data: { id: ids[1], nodeId: joint } });
      expect(modelStore.loads.map(l => l.data.id)).toEqual(ids);
      expect(modelStore.loads.map(magnitude)).toEqual(forces);
      expect(modelStore.supports.get(s1)?.nodeId).toBe(joint);
    } finally { reuse.mockRestore(); }
  });
});

it.each([[0], [0, 0.5], [0.5, 1], [0, 0.8, 0.4, 1]])('review #2491 Explore rejects incomplete spatial curves at %j', (...stations) => {
  const component = (tPositions: number[]) => ({ elements: [{ elementId: 1, tPositions, posValues: tPositions.map(() => 7), negValues: tPositions.map(() => -2) }] });
  const base = { elementForces: [], reactions: [], displacements: [] };
  for (const t of [stations, [0, 0.5, 1]]) {
    const diagram = component(t);
    const env = { maxAbsResults3D: base, axial: diagram, momentY: diagram, momentZ: diagram, shearY: diagram, shearZ: diagram };
    const r = response3D(base, { members: [1], supports: [], nodes: [] }, env as never);
    for (const k of ['axial', 'moment', 'shear'] as const) expect(Number.isFinite(r[k])).toBe(t !== stations);
  }
});

it('review #2491 Explore clears the live indicator when a solve fails', () => {
  whatIf.open();
  modelStore.addNodalLoad(n2, 0, P);
  resultsStore.setResults(solve());
  expect(render(WhatIfPanel).body).toContain('data-testid="whatif-live"');
  try {
    uiStore.liveCalcError = 'failed solve';
    const html = render(WhatIfPanel).body;
    expect(html).toContain('failed solve');
    expect(html).not.toContain('data-testid="whatif-live"');
  } finally { uiStore.liveCalcError = null; }
});

it('known wrong result: #2491 rejects partial planar peak curves without a row inventory', () => {
  const result = solve();
  const curve = (elementId: number, tPositions: number[]) => ({
    elementId, tPositions, posValues: tPositions.map(() => 3), negValues: tPositions.map(() => -2),
  });
  const good = { elements: [curve(m1, [0, 1]), curve(m2, [0, 1])] };
  const short = { elements: [curve(m1, [0, 1]), curve(m2, [0, 0.5])] };
  const envelope = { maxAbsResults: result, axial: good, moment: short, shear: good };
  expect(response2D(result, undefined, envelope as never)).toMatchObject({ axial: 3, moment: NaN, shear: 3 });
});

it.each(['2d', '3d'] as const)('known wrong result: #2491 distinguishes P-delta and static references in %s', async mode => {
  const { solvePDelta, solvePDelta3D } = await import('../../engine/wasm-solver');
  modelStore.clear();
  uiStore.analysisMode = mode;
  const space = mode === '3d';
  const root = modelStore.addNode(0, 0, 0), tip = modelStore.addNode(4, 0, 0);
  modelStore.addElement(root, tip);
  modelStore.addSupport(root, space ? 'fixed3d' : 'fixed');
  if (space) {
    modelStore.addNodalLoad3D(tip, -3, 0, -1, 0, 0, 0);
    const second = solvePDelta3D(modelStore.buildSolverInput3D()!);
    expect(second.converged).toBe(true);
    resultsStore.setPDeltaResult3D(second);
  } else {
    modelStore.addNodalLoad(tip, -3, -1);
    const second = solvePDelta(modelStore.buildSolverInput()!);
    expect(second.converged).toBe(true);
    resultsStore.setPDeltaResult(second);
  }
  whatIf.open();
  expect(whatIf.reference?.delta).toBeGreaterThan(0);
  whatIf.setAll('e', 2);
  settle();
  if (space) {
    const linear = modelStore.solve3D();
    if (!linear || typeof linear === 'string') throw Error(String(linear));
    resultsStore.setResults3D(linear);
  } else resultsStore.setResults(solve());
  expect(whatIf.screenResponse()?.delta).toBeGreaterThan(0);
  expect(whatIf.reference).toBeNull();
});

it.each(['2d', '3d'] as const)('known wrong result: #2491 a refused cut retains independent edits in %s', mode => {
  uiStore.analysisMode = mode;
  if (mode === '3d') modelStore.addNodalLoad3D(n2, P, 0, 0, 0, 0, 0);
  else modelStore.addNodalLoad(n2, P, 0);
  const split = vi.spyOn(modelStore, 'splitMember').mockReturnValue(null);
  try {
    whatIf.open();
    whatIf.setSupportAlong(s1, m1, 0.4);
    whatIf.setLoadNode(0, n3);
    whatIf.setNodeShift(n3, 0, 1);
    settle();
    expect(split).toHaveBeenCalled();
    expect(modelStore.supports.get(s1)?.nodeId).toBe(n1);
    expect.soft(modelStore.loads[0]?.data).toMatchObject({ nodeId: n3 });
    expect(modelStore.nodes.get(n3)?.x).toBe(9);
  } finally { split.mockRestore(); }
});

it.each(['2d', '3d'] as const)('known wrong result: #2491 a selection without results gets its own reference solve after another selection has one in %s', async mode => {
  uiStore.analysisMode = mode;
  const space = mode === '3d';
  modelStore.addNodalLoad(n2, 0, P);
  const caseSolve = () => {
    const r = space ? modelStore.solve3D() : modelStore.solve();
    if (!r || typeof r === 'string') throw new Error(String(r));
    return r;
  };
  const first = caseSolve();
  if (space) resultsStore.setResults3D(first as AnalysisResults3D); else resultsStore.setResults(first as ReturnType<typeof solve>);
  const run = vi.spyOn(calc, 'runLiveCalc').mockResolvedValue();
  try {
    whatIf.open();
    await whatIf.startReferenceSolve();
    expect(whatIf.reference).not.toBeNull();
    expect(run).not.toHaveBeenCalled();
    const second = caseSolve();
    const caseId = modelStore.model.loadCases[0]?.id ?? 1;
    if (space) resultsStore.setCombinationResults3D(new Map(), new Map(), null);
    else resultsStore.setCombinationResults(new Map(), new Map(), null);
    resultsStore.activeView = 'single';
    resultsStore.activeCaseId = caseId;
    expect(whatIf.reference).toBeNull();
    run.mockImplementation(async () => {
      if (space) resultsStore.setCombinationResults3D(new Map([[caseId, second as AnalysisResults3D]]), new Map(), null);
      else resultsStore.setCombinationResults(new Map([[caseId, second as ReturnType<typeof solve>]]), new Map(), null);
      resultsStore.activeView = 'single';
      resultsStore.activeCaseId = caseId;
    });
    await whatIf.startReferenceSolve();
    expect(run).toHaveBeenCalledTimes(1);
    expect(whatIf.reference).toEqual(space ? response3D(second as AnalysisResults3D) : response2D(second as ReturnType<typeof solve>));
    await whatIf.startReferenceSolve();
    expect(run).toHaveBeenCalledTimes(1);
  } finally {
    run.mockRestore();
  }
});

function recordLoadWrites(): { writes: (readonly Load[])[]; stop: () => void } {
  const writes: (readonly Load[])[] = [];
  const descriptor = Object.getOwnPropertyDescriptor(modelStore.model, 'loads')!;
  Object.defineProperty(modelStore.model, 'loads', {
    configurable: true,
    enumerable: descriptor.enumerable,
    get: descriptor.get,
    set(value) { writes.push(value); descriptor.set!.call(this, value); },
  });
  return { writes, stop: () => Object.defineProperty(modelStore.model, 'loads', descriptor) };
}

describe('a what-if change that moves no load', () => {
  it('keeps the load list the baseline restored, and installs a new one once a load moves', () => {
    modelStore.addPointLoadOnElement(m1, 1, P);
    modelStore.addNodalLoad(n2, 0, 2 * P);
    modelStore.addPointLoadOnElement(m2, 2.5, 3 * P);
    whatIf.open();
    const { writes, stop } = recordLoadWrites();
    try {
      whatIf.setNodeShift(n2, 1, 0.5);
      settle();
      const before = structuredClone(modelStore.model.loads);
      expect(writes).toHaveLength(1);
      expect(modelStore.model.loads).toBe(writes[0]);
      expect(writes[0]!.map(station)).toEqual([point(1), nodal(n2), point(2.5)]);
      expect(writes[0]!.map(magnitude)).toEqual([P, 2 * P, 3 * P]);
      whatIf.setLoadAt(0, 3);
      settle();
      expect(writes.length).toBe(3);
      const restored = writes[1]!;
      expect(modelStore.model.loads).not.toBe(restored);
      expect(restored.map(station)).toEqual([point(1), nodal(n2), point(2.5)]);
      expect(restored.map(magnitude)).toEqual([P, 2 * P, 3 * P]);
      expect(modelStore.model.loads[1]).toBe(restored[1]);
      expect(modelStore.model.loads[2]).toBe(restored[2]);
      expect(restored).toEqual(before);
      expect(modelStore.model.loads.slice(1)).toEqual(before.slice(1));
      expect(modelStore.model.loads.map(station)).toEqual([point(3), nodal(n2), point(2.5)]);
      expect(modelStore.model.loads.map(magnitude)).toEqual([P, 2 * P, 3 * P]);
    } finally {
      stop();
    }
  });
});

describe('a what-if change that scales no load', () => {
  it('scales only the loads whose factor is not 1, and keeps the restored list once every factor is back to 1', () => {
    modelStore.addPointLoadOnElement(m1, 1, P);
    modelStore.addNodalLoad(n2, 0, 5 * P);
    whatIf.open();
    expect(modelStore.model.loads.map(magnitude)).toEqual([P, 5 * P]);
    whatIf.setLoadFactor(0, 2);
    whatIf.setLoadFactor(1, 3);
    settle();
    expect(modelStore.model.loads.map(magnitude)).toEqual([2 * P, 15 * P]);
    const { writes, stop } = recordLoadWrites();
    try {
      whatIf.setLoadFactor(0, 1);
      settle();
      expect(modelStore.model.loads.map(magnitude)).toEqual([P, 15 * P]);
      expect(modelStore.model.loads.map(station)).toEqual([point(1), nodal(n2)]);
      writes.length = 0;
      whatIf.setLoadFactor(1, 1);
      settle();
      expect(writes).toHaveLength(1);
      expect(modelStore.model.loads).toBe(writes[0]);
      expect(modelStore.model.loads.map(magnitude)).toEqual([P, 5 * P]);
      expect(modelStore.model.loads.map(station)).toEqual([point(1), nodal(n2)]);
    } finally {
      stop();
    }
  });

  it('restores both baseline loads in one write when both factors return to 1 in the same debounce window', () => {
    modelStore.addPointLoadOnElement(m1, 1, P);
    modelStore.addNodalLoad(n2, 0, 5 * P);
    whatIf.open();
    expect(modelStore.model.loads.map(magnitude)).toEqual([P, 5 * P]);
    whatIf.setLoadFactor(0, 2);
    whatIf.setLoadFactor(1, 3);
    settle();
    expect(modelStore.model.loads.map(magnitude)).toEqual([2 * P, 15 * P]);
    const { writes, stop } = recordLoadWrites();
    try {
      whatIf.setLoadFactor(0, 1);
      whatIf.setLoadFactor(1, 1);
      expect(writes).toHaveLength(0);
      settle();
      expect(writes).toHaveLength(1);
      expect(modelStore.model.loads).toBe(writes[0]);
      expect(modelStore.model.loads.map(magnitude)).toEqual([P, 5 * P]);
      expect(modelStore.model.loads.map(station)).toEqual([point(1), nodal(n2)]);
    } finally {
      stop();
    }
  });
});
