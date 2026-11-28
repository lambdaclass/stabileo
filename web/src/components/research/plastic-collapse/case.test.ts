import { afterEach, describe, expect, it, vi } from 'vitest';
import { checks, compare, cornerMoment, cumulativeStep, events, fixed, governing, hingeNode, isPaper, mechanisms, PAPER, portal, portalInput, residual, run, viewer, type Result } from './case';
import { fill, plasticLocale, ps, strings } from './i18n';
import { publicI18n, setLocale } from '../../../lib/i18n/store.svelte';
import { PUBLIC_LOCALES } from '../../../lib/i18n/offered';
import replayFile from '../../../../../research/benchmarks/plastic-collapse/results/stabileo_results.json';
vi.mock('../../../lib/engine/wasm-solver', () => ({ initSolver: vi.fn(), solvePlastic3D: vi.fn() }));
import { initSolver, solvePlastic3D } from '../../../lib/engine/wasm-solver';

const replay = replayFile.result as Result;
const original = publicI18n.locale;
afterEach(() => setLocale(original));

describe('portal mechanism benchmark', () => {
  it('derives all three bounds from the shared case', () => {
    expect(mechanisms()).toEqual(portal.reference);
    expect(Math.min(...Object.values(mechanisms()))).toBe(portal.reference.combined);
    expect(mechanisms().combined).toBe(600 / 7);
  });
  it('solves the model the formulas describe', () => {
    const { nodes, elements, supports, loads } = portal.input.solver;
    const at = (id: number) => Object.values(nodes).find(n => n.id === id)!;
    expect(Object.values(nodes).map(n => [n.id, n.x, n.y, n.z])).toEqual([
      [1, 0, 0, 0], [2, 0, 0, portal.height], [3, portal.span, 0, portal.height], [4, portal.span, 0, 0], [5, portal.span / 2, 0, portal.height],
    ]);
    expect(Object.values(elements).map(e => [e.id, e.nodeI, e.nodeJ])).toEqual([[1, 1, 2], [2, 2, 5], [3, 4, 3], [4, 5, 3]]);
    expect(Object.values(elements).every(e => e.sectionId === 1 && !e.releaseMyStart && !e.releaseMyEnd && !e.releaseMzStart && !e.releaseMzEnd)).toBe(true);
    expect(Object.values(supports).map(s => [s.nodeId, s.rx, s.ry, s.rz, s.rrx, s.rry, s.rrz])).toEqual([[1, true, true, true, true, true, true], [4, true, true, true, true, true, true]]);
    expect(loads.map(l => l.data)).toEqual([
      { nodeId: 2, fx: portal.horizontal, fy: 0, fz: 0, mx: 0, my: 0, mz: 0 },
      { nodeId: 5, fx: 0, fy: 0, fz: -portal.vertical, mx: 0, my: 0, mz: 0 },
    ]);
    expect(at(5).x).toBe(portal.span / 2);
    expect(portal.input.mpOverrides).toEqual({ 1: [portal.mp, portal.mp] });
    expect(portal.leftCornerMoment).toBeCloseTo(300 / 7, 12);
    expect(cornerMoment(mechanisms().combined)).toBeCloseTo(portal.leftCornerMoment, 12);
  });
  it('shows signed differences from all bounds, not three collapse predictions', () => {
    const rows = compare({ collapseFactor: 600 / 7, isMechanism: true, steps: [{ loadFactor: 1, results: { displacements: [] } }] });
    expect(rows[2].difference).toBe(0);
    expect(rows[0].difference).toBeCloseTo(-100 / 7, 10);
    expect(() => compare({ collapseFactor: NaN, isMechanism: false, steps: [] })).toThrow();
  });
  it('uses the production 3D WASM wrapper and propagates refusals', async () => {
    vi.mocked(solvePlastic3D).mockImplementation(() => { throw new Error('refused'); });
    await expect(run()).rejects.toThrow('refused');
    expect(initSolver).toHaveBeenCalled();
    expect(solvePlastic3D).toHaveBeenCalledWith(portal.input);
  });
  it('maps the XZ frame to the shared viewer without losing the split beam', () => {
    const data = viewer();
    expect(data.xy).toEqual([0, 0, 0, 3, 4, 3, 4, 0, 2, 3]);
    expect(data.cells).toEqual([0, 1, 1, 4, 3, 2, 4, 2]);
    const frame = viewer({ loadFactor: 1, results: { displacements: [1, 2, 3, 4, 5].map(nodeId => ({ nodeId, ux: nodeId, uz: -10 * nodeId })) } });
    expect(frame.displacement).toEqual([1, -10, 2, -20, 3, -30, 4, -40, 5, -50]);
    expect(() => viewer({ loadFactor: 1, results: { displacements: [] } })).toThrow('Missing');
  });
  it('accumulates event displacement increments', () => {
    const steps = [1, 2].map(n => ({ loadFactor: n, results: { displacements: [{ nodeId: 1, ux: n, uz: -n }] } }));
    expect(cumulativeStep(steps, 1)?.results.displacements).toEqual([{ nodeId: 1, ux: 3, uz: -3 }]);
    expect(cumulativeStep([], 0)).toBeUndefined();
  });
});

describe('model parameters', () => {
  it('builds exactly the shared case for our example', () => {
    expect(isPaper(PAPER)).toBe(true);
    expect(portalInput(PAPER)).toEqual(portal.input);
    expect(portalInput()).not.toBe(portal.input);
  });
  it('moves the roof and scales the vertical load for a variant', () => {
    const p = { ...PAPER, height: 4.5, vertical: 3 };
    const input = portalInput(p);
    expect(Object.values(input.solver.nodes).map(n => [n.id, n.x, n.z])).toEqual([[1, 0, 0], [2, 0, 4.5], [3, 4, 4.5], [4, 4, 0], [5, 2, 4.5]]);
    expect(input.solver.loads.map(l => [l.data.nodeId, l.data.fx, l.data.fz])).toEqual([[2, 1, 0], [5, 0, -3]]);
    expect(portal.input.solver.nodes['2'].z).toBe(3);
  });
  it('switches the governing mechanism at V/H = h/L and V/H = 4h/L, and reports ties', () => {
    expect(governing(PAPER)).toBe('combined');
    expect(governing({ ...PAPER, vertical: 0.5 })).toBe('sway');
    expect(governing({ ...PAPER, vertical: 4 })).toBe('beam');
    expect(governing({ ...PAPER, vertical: 0.75 })).toBeNull();
    expect(governing({ ...PAPER, vertical: 3 })).toBeNull();
    expect(governing({ ...PAPER, height: 2 })).toBeNull();
    const aboveMinimum = { ...PAPER, vertical: 1.5 };
    const bounds = mechanisms(aboveMinimum);
    expect(bounds.beam).toBe(bounds.sway);
    expect(bounds.combined).toBeLessThan(bounds.beam);
    expect(governing(aboveMinimum)).toBe('combined');
    expect(mechanisms({ ...PAPER, vertical: 4 }).beam).toBe(50);
  });
});

describe('the recorded replay', () => {
  it('matches the native expectations event by event', () => {
    expect(replay.steps).toHaveLength(portal.events.length);
    replay.steps.forEach((step, i) => {
      const expected = portal.events[i];
      expect(step.hingesFormed).toHaveLength(1);
      const [hinge] = step.hingesFormed!;
      expect([hinge.elementId, hinge.end, Math.sign(hinge.momentY)]).toEqual([expected.elementId, expected.end, expected.momentSign]);
      expect(Math.abs(Math.abs(hinge.momentY) - portal.mp)).toBeLessThan(portal.yieldTolerance * portal.mp);
      expect(Math.abs(step.loadFactor - expected.loadFactor)).toBeLessThan(portal.tolerance);
    });
    expect(Math.abs(replay.collapseFactor - portal.reference.combined)).toBeLessThan(portal.tolerance);
  });
  it('locates the hinges of the combined mechanism, with the left roof corner cancelled', () => {
    expect(events(replay).map(e => e.hinges.map(h => [h.place, Math.sign(h.momentY)]))).toEqual([
      [['rightCorner', -1]], [['midspan', 1]], [['rightBase', 1]], [['leftBase', 1]],
    ]);
    expect(hingeNode({ elementId: 1, end: 'end' })).toBe(2);
    expect(() => hingeNode({ elementId: 9, end: 'start' })).toThrow();
  });
  it('passes every displayed check and balances the loads', () => {
    expect(checks(replay).map(c => [c.id, c.passed])).toEqual([
      ['collapse', true], ['mechanism', true], ['hinges', true], ['yield', true], ['equilibrium', true], ['corner', true],
    ]);
    const r = residual(replay);
    for (const v of [r.fx, r.fz, r.my]) expect(Math.abs(v)).toBeLessThan(portal.equilibriumTolerance);
  });
  it('fails the checks a wrong result would break', () => {
    const shifted = { ...replay, collapseFactor: replay.collapseFactor + 1e-3 };
    expect(checks(shifted).filter(c => !c.passed).map(c => c.id)).toEqual(['collapse', 'equilibrium', 'corner']);
    const wrongHinge = { ...replay, steps: replay.steps.map((s, i) => (i === 3 ? { ...s, hingesFormed: [{ ...s.hingesFormed![0], elementId: 2, end: 'start' }] } : s)) };
    expect(checks(wrongHinge).find(c => c.id === 'hinges')!.passed).toBe(false);
    const unyielded = { ...replay, steps: replay.steps.map(s => ({ ...s, hingesFormed: s.hingesFormed?.map(h => ({ ...h, momentY: 0 })) })) };
    expect(checks(unyielded).find(c => c.id === 'hinges')!.passed).toBe(false);
    const flipped = { ...replay, steps: replay.steps.map((s, i) => (i === 1 ? { ...s, hingesFormed: s.hingesFormed?.map(h => ({ ...h, momentY: -h.momentY })) } : s)) };
    expect(checks(flipped).find(c => c.id === 'hinges')!.passed).toBe(false);
    const overYield = { ...replay, steps: replay.steps.map((s, i) => (i === 0 ? { ...s, results: { ...s.results, elementForces: s.results.elementForces!.map(f => (f.elementId === 2 ? { ...f, myStart: f.myStart - 200 } : f)) } } : s)) };
    expect(checks(overYield).find(c => c.id === 'yield')!.passed).toBe(false);
    const last = replay.steps.length - 1;
    const lateHinge = replay.steps[last].hingesFormed![0];
    const overYieldThenDetached = { ...overYield, steps: overYield.steps.map((s, i) => (i === last ? { ...s, results: { ...s.results, elementForces: s.results.elementForces!.map(f => (f.elementId === lateHinge.elementId ? { ...f, [lateHinge.end === 'start' ? 'myStart' : 'myEnd']: f[lateHinge.end === 'start' ? 'myStart' : 'myEnd'] + 50 } : f)) } } : s)) };
    expect(checks(overYieldThenDetached).find(c => c.id === 'hinges')!.passed).toBe(false);
    expect(checks({ ...replay, warnings: ['x'] }).find(c => c.id === 'mechanism')!.passed).toBe(false);
    const moved = { ...replay, steps: replay.steps.map((s, i) => (i === 0 ? { ...s, hingesFormed: [...s.hingesFormed!, ...replay.steps[1].hingesFormed!] } : i === 1 ? { ...s, hingesFormed: [] } : s)) };
    expect(checks(moved).filter(c => !c.passed).map(c => c.id)).toEqual(['hinges']);
    const unknownMember = { ...replay, steps: replay.steps.map(s => ({ ...s, results: { ...s.results, elementForces: s.results.elementForces!.map(f => (f.elementId === 4 ? { ...f, elementId: 9 } : f)) } })) };
    expect(checks(unknownMember).find(c => c.id === 'yield')!.passed).toBe(false);
    const transient = { ...replay, steps: replay.steps.map((s, i) => (i === 0 || i === 2 ? { ...s, results: { ...s.results, elementForces: s.results.elementForces!.map(f => (f.elementId === 1 ? { ...f, myEnd: f.myEnd + (i === 0 ? 150 : -150) } : f)) } } : s)) };
    expect(checks(transient).filter(c => !c.passed).map(c => c.id)).toEqual(['yield']);
    const deferred = { ...replay, steps: replay.steps.map((s, i) => (i === 0 ? { ...s, results: { ...s.results, elementForces: [] } } : i === 1 ? { ...s, results: { ...s.results, elementForces: s.results.elementForces!.map(f => { const first = replay.steps[0].results.elementForces!.find(g => g.elementId === f.elementId)!; return { ...f, myStart: f.myStart + first.myStart, myEnd: f.myEnd + first.myEnd }; }) } } : s)) };
    expect(checks(deferred).find(c => c.id === 'yield')!.passed).toBe(false);
    const freeNodes = { ...replay, steps: replay.steps.map(s => ({ ...s, results: { ...s.results, reactions: s.results.reactions!.map(r => ({ ...r, nodeId: r.nodeId === 1 ? 2 : 3 })) } })) };
    expect(checks(freeNodes).find(c => c.id === 'equilibrium')!.passed).toBe(false);
    for (const hinge of [{ elementId: 9 }, { end: 'middle' }]) {
      const malformed = { ...replay, steps: replay.steps.map((s, i) => (i === 0 ? { ...s, hingesFormed: [{ ...s.hingesFormed![0], ...hinge }] } : s)) };
      expect(checks(malformed).find(c => c.id === 'hinges')!.passed).toBe(false);
    }
    const unloaded = { ...replay, steps: replay.steps.map(s => ({ ...s, results: { ...s.results, elementForces: s.results.elementForces!.map(f => (f.elementId === 1 ? f : { ...f, myStart: 0, myEnd: 0 })) } })) };
    expect(checks(unloaded).find(c => c.id === 'hinges')!.passed).toBe(false);
    const zeroLoads = { ...replay, steps: replay.steps.map(s => ({ ...s, loadFactor: 0 })) };
    expect(checks(zeroLoads).filter(c => !c.passed).map(c => c.id)).toEqual(['hinges']);
    const reversedCorner = { ...replay, steps: replay.steps.map(s => ({ ...s, results: { ...s.results, elementForces: s.results.elementForces!.map(f => (f.elementId === 1 ? { ...f, myEnd: -f.myEnd } : f)) } })) };
    expect(checks(reversedCorner).filter(c => !c.passed).map(c => c.id)).toEqual(['equilibrium', 'corner']);
  });
});

describe('page text', () => {
  it('formats a rounded zero without a sign', () => {
    expect(fixed(-1.41824330057716e-11, 'en')).toBe('0.000000');
    expect(fixed(-14.285714285728, 'en')).toBe('-14.285714');
    expect(fixed(85.71428571427153, 'es')).toBe('85,714286');
    expect(fixed(NaN, 'en')).toBe('NaN');
  });
  it('has the same keys in every public locale', () => {
    const shape = (o: object): unknown => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v.length : typeof v === 'object' ? shape(v) : typeof v]));
    for (const code of PUBLIC_LOCALES) {
      const locale = strings[code as keyof typeof strings];
      expect(locale, code).toBeDefined();
      expect(shape(locale)).toEqual(shape(strings.en));
      const flat = JSON.stringify(locale);
      expect(flat).not.toMatch(/"\s*"/);
    }
    expect(Object.keys(strings).sort()).toEqual(['de', 'en', 'es', 'fr', 'hu', 'pt', 'tr', 'zh']);
  });
  it('builds the model description from the solved parameters', () => {
    for (const locale of Object.values(strings)) {
      const text = fill(locale.model, { span: portal.span, height: portal.height, mp: portal.mp, horizontal: portal.horizontal, vertical: portal.vertical });
      expect(text).not.toMatch(/[{}]/);
      for (const n of [portal.span, portal.height, portal.mp, portal.horizontal, portal.vertical]) expect(text).toContain(`${n} `);
      expect(fill(locale.checks.corner, { corner: 1 })).not.toMatch(/[{}]/);
      expect(fill(locale.nodalHeading, { event: 4 })).toContain('4');
      expect(fill(locale.amplified, { scale: 10 })).toContain('10');
    }
  });
  it('follows the visitor language for every public locale', () => {
    for (const code of PUBLIC_LOCALES) {
      setLocale(code);
      expect(plasticLocale()).toBe(code);
      expect(ps()).toBe(strings[code as keyof typeof strings]);
    }
  });
});

it('signed absolute residuals are stated for every locale', () => {
  for (const locale of PUBLIC_LOCALES) {
    for (const item of [strings[locale].equilibriumVariant, strings[locale].checks.equilibrium]) {
      for (const residual of ['|ΣRₓ + λH|', '|ΣR_z − λV|', '|ΣM + λ(Hh + VL/2)|']) expect(item).toContain(residual);
    }
  }
  expect(strings.hu.tie).toContain('felső korlát');
});

it.each(['beam', 'sway'] as const)('checks signed %s collapse actions independently of the replay', mode => {
  const p = { ...PAPER, vertical: (mode === 'beam' ? 4 : 0.5) * PAPER.horizontal };
  const lambda = mechanisms(p)[mode];
  const mp = p.mp;
  const leftColumnEnd = mode === 'beam' ? mp : -mp;
  const actions = [
    { elementId: 1, myStart: mode === 'beam' ? mp / 2 : mp, myEnd: leftColumnEnd },
    { elementId: 2, myStart: -leftColumnEnd, myEnd: mode === 'beam' ? mp : 2 * mp / 3 },
    { elementId: 3, myStart: mp, myEnd: -mp },
    { elementId: 4, myStart: mode === 'beam' ? mp : 2 * mp / 3, myEnd: -mp },
  ];
  const formed = [
    { elementId: 3, end: 'start', momentY: mp },
    { elementId: 3, end: 'end', momentY: -mp },
    { elementId: 1, end: 'end', momentY: leftColumnEnd },
    mode === 'beam' ? { elementId: 4, end: 'start', momentY: mp } : { elementId: 1, end: 'start', momentY: mp },
  ].map(h => ({ ...h, loadFactor: lambda }));
  const rightVertical = (actions[0].myStart + actions[2].myStart + lambda * (p.horizontal * p.height + p.vertical * p.span / 2)) / p.span;
  const reactions = [
    { nodeId: 1, fx: (actions[0].myEnd - actions[0].myStart) / p.height, fz: lambda * p.vertical - rightVertical, my: actions[0].myStart },
    { nodeId: 4, fx: (actions[2].myEnd - actions[2].myStart) / p.height, fz: rightVertical, my: actions[2].myStart },
  ];
  const r: Result = { collapseFactor: lambda, isMechanism: true, steps: [{ loadFactor: lambda, hingesFormed: formed, results: { displacements: [], elementForces: actions, reactions } }] };
  const verdict = (id: string) => checks(r, p).find(c => c.id === id)!.passed;
  expect(checks(r, p).filter(c => !c.passed)).toEqual([]);
  if (mode === 'sway') {
    expect(reactions[0].fx).toBe(-lambda * p.horizontal / 2);
    expect(reactions[1].fx).toBe(reactions[0].fx);
    reactions[0].fx *= 2;
    reactions[1].fx = 0;
    expect(verdict('equilibrium')).toBe(false);
    reactions[0].fx /= 2;
    reactions[1].fx = reactions[0].fx;
  }
  if (mode === 'beam') {
    actions[1].myStart *= -1;
    expect(verdict('hinges')).toBe(false);
    actions[1].myStart *= -1;
  }
  formed.pop();
  expect(verdict('hinges')).toBe(false);
  reactions[0].fx += 2e-8 * lambda * p.horizontal;
  expect(verdict('equilibrium')).toBe(false);
});

it('distinguishes both sides of each portal transition independently of load normalization', () => {
  for (const horizontal of [1, 2]) {
    for (const [ratio, below, above] of [[0.75, 'sway', 'combined'], [3, 'combined', 'beam']] as const) {
      const mode = (r: number) => governing({ ...PAPER, horizontal, vertical: r * horizontal });
      expect(mode(ratio)).toBeNull();
      expect(mode(ratio - 1e-8)).toBe(below);
      expect(mode(ratio + 1e-8)).toBe(above);
    }
  }
});

it('enforces the same support balance for equivalent collapse loads', () => {
  for (const scale of [1, 2]) {
    const p = { ...PAPER, horizontal: PAPER.horizontal * scale, vertical: PAPER.vertical * scale };
    const result = structuredClone(replay);
    result.collapseFactor /= scale;
    const equilibrated = () => checks(result, p).find(c => c.id === 'equilibrium')!.passed;
    expect(equilibrated()).toBe(true);
    result.steps[0].results.reactions![0].fx += 1e-7;
    expect(equilibrated()).toBe(false);
  }
});

it.skip('known wrong result: #2505 — rejects a globally balanced horizontal reaction transfer between columns', () => {
  const result = structuredClone(replay);
  const reactions = result.steps[0].results.reactions!;
  reactions[0].fx += 1;
  reactions[1].fx -= 1;
  expect(checks(result).find(c => c.id === 'equilibrium')!.passed).toBe(false);
});

it.skip('known wrong result: #2505 — rejects a globally balanced transfer of vertical reactions and base moments', () => {
  const result = structuredClone(replay);
  const [left, right] = result.steps[0].results.reactions!;
  left.fz -= 1;
  right.fz += 1;
  left.my += PAPER.span;
  expect(checks(result).find(c => c.id === 'equilibrium')!.passed).toBe(false);
});

it.skip('known wrong result: #2505 — requires event loads to follow the rescaled collapse path', () => {
  const p = { ...PAPER, horizontal: 2 * PAPER.horizontal, vertical: 2 * PAPER.vertical };
  const result = structuredClone(replay);
  result.collapseFactor /= 2;
  const hinges = () => checks(result, p).find(c => c.id === 'hinges')!.passed;
  expect(hinges()).toBe(false);
  for (const step of result.steps) step.loadFactor /= 2;
  expect(hinges()).toBe(false);
  for (const step of result.steps) for (const hinge of step.hingesFormed!) hinge.loadFactor /= 2;
  expect(hinges()).toBe(true);
});
