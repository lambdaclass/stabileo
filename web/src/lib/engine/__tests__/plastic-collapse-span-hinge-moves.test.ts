/**
 * A span hinge under a distributed load moves with the peak of the moment, so at no step does any
 * section pass Mp, and the history still ends at the certified collapse factor.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { historyStore, modelStore, uiStore } from '../../store';
import { plasticHistory2D } from '../plastic-collapse';
import * as kinematics from '../plastic/kinematics';
import * as planar from '../kinematic-2d';
import * as diagrams from '../diagrams';
import * as peaks from '../plastic/span-peaks';
import * as wasm from '../wasm-solver';
import { memberPlasticMoments, runPlasticCollapse } from '../../actions/plastic';
import { initSolver } from '../wasm-solver';
import { computeDiagramValueAt } from '../diagrams';
import { hingePlaceAt } from '../plastic/hinge-place';

beforeAll(async () => { await initSolver(); });

const SAMPLES = 20_000;

async function collapse(example: string) {
  historyStore.clear(); uiStore.analysisMode = '2d'; modelStore.clear();
  await modelStore.loadExample(example);
  const run = runPlasticCollapse()!;
  const members = memberPlasticMoments(modelStore.buildSolverInput(false)!, run.mps);
  const mp = (id: number) => members.get(id)!;
  const peaks = run.result.steps.map(step => {
    expect(step.results.elementForces.map(ef => ef.elementId).sort()).toEqual([...members.keys()].sort());
    return Math.max(...step.results.elementForces.map(ef => {
      let worst = 0;
      for (let i = 0; i <= SAMPLES; i++) worst = Math.max(worst, Math.abs(computeDiagramValueAt('moment', i / SAMPLES, ef)));
      return worst / mp(ef.elementId);
    }));
  });
  return { r: run.result, mp, peaks };
}

describe('the moment stays within Mp at every step of the hinge history', () => {
  it('"Portal Frame": the beam hinge forms where the moment first peaks and ends at midspan, at 1925/27', async () => {
    const { r, peaks } = await collapse('portal-frame');
    expect(peaks).toHaveLength(4);
    for (const p of peaks) expect(p).toBeLessThanOrEqual(1 + 1e-6);
    expect(r.isMechanism && !r.unresolved && !r.limit && !r.withheld).toBe(true);
    expect(r.collapseFactor).toBeCloseTo(1925 / 27, 9);
    expect(Math.abs(r.steps.at(-1)!.loadFactor / r.collapseFactor - 1)).toBeLessThan(1e-9);
    expect(r.hinges.length).toBeLessThanOrEqual(r.degree + 1);
    expect(r.hinges.every((h) => h.unloadedAt === undefined)).toBe(true);
    const beam = r.hinges.find((h) => h.elementId === 2)!;
    expect(hingePlaceAt(beam, beam.step).x).toBeLessThan(3 - 0.05);
    expect(beam.x).toBeCloseTo(3, 9);
  });

  it('"Spring Support": the span hinge moves from the elastic peak to (√2 − 1)L from the pin, at (6 + 4√2)Mp/(qL²)', async () => {
    const { r, mp, peaks } = await collapse('spring-support');
    for (const p of peaks) expect(p).toBeLessThanOrEqual(1 + 1e-6);
    expect(r.isMechanism && !r.unresolved && !r.limit && !r.withheld).toBe(true);
    const L = 3, q = 20;
    expect(r.collapseFactor).toBeCloseTo(((6 + 4 * Math.SQRT2) * mp(1)) / (q * L * L), 6);
    expect(Math.abs(r.steps.at(-1)!.loadFactor / r.collapseFactor - 1)).toBeLessThan(1e-9);
    expect(r.hinges.length).toBeLessThanOrEqual(r.degree + 1);
    expect(r.hinges.every((h) => h.unloadedAt === undefined)).toBe(true);
    const span = r.hinges.find((h) => h.elementId === 1 && h.x > 1e-9 && h.x < L - 1e-9)!;
    expect(hingePlaceAt(span, span.step).x).toBeGreaterThan(1.8);
    expect(span.x).toBeCloseTo((Math.SQRT2 - 1) * L, 6);
    expect(r.steps.at(-1)!.trace.moved?.map((m) => m.to)).toEqual([expect.closeTo((Math.SQRT2 - 1) * L, 6)]);
  });
});

describe('#758 — history evidence', () => {
  it('keeps the event at its formation coordinate after the portal hinge moves', async () => {
    const { r } = await collapse('portal-frame');
    const moved = r.hinges.find(h => h.track?.length)!;
    const formation = r.steps[moved.step].hingesFormed.find(h => h.elementId === moved.elementId)!;
    expect(formation.x).toBeCloseTo(moved.track![0].x, 9);
    expect(formation.position).toBeCloseTo(moved.track![0].position, 9);
    expect(formation.x).not.toBe(moved.x);
  });

  it('known wrong result: #1927 — a trial movement without a next increment preserves the last accepted hinge', async () => {
    historyStore.clear(); uiStore.analysisMode = '2d'; modelStore.clear();
    await modelStore.loadExample('portal-frame');
    const input = modelStore.buildSolverInput(false)!;
    const moments = memberPlasticMoments(input, runPlasticCollapse()!.mps);
    let trial = false;
    const minimum = peaks.interiorMinimum;
    const search = vi.spyOn(peaks, 'interiorMinimum').mockImplementation((...args) => {
      const result = minimum(...args);
      if (result && result.value < 0) trial = true;
      return result;
    });
    const solve = wasm.solve;
    let trialSolves = 0;
    const failedIncrement = vi.spyOn(wasm, 'solve').mockImplementation((model, session) => {
      if (!trial) return solve(model, session);
      trialSolves++;
      return solve({ ...model, loads: [] });
    });
    try {
      const history = plasticHistory2D(input, { mp: id => moments.get(id)!, np: () => Infinity });
      expect(trialSolves).toBeGreaterThan(0);
      const hinge = history.hinges.find(h => h.position !== undefined && h.position > 0 && h.position < 1)!;
      const formed = history.steps[hinge.step].hingesFormed.find(h => h.elementId === hinge.elementId)!;
      expect(hinge.x).toBe(formed.x);
      expect(hinge.position).toBe(formed.position);
      expect(hinge.track).toBeUndefined();
    } finally { failedIncrement.mockRestore(); search.mockRestore(); }
  });

  it('withholds a history whose hinge location never settles', async () => {
    historyStore.clear(); uiStore.analysisMode = '2d'; modelStore.clear();
    await modelStore.loadExample('portal-frame');
    const original = peaks.interiorMinimum;
    let moves = 0;
    const search = vi.spyOn(peaks, 'interiorMinimum').mockImplementation((...args) => {
      const found = original(...args);
      if (!found || found.value >= 0) return found;
      const t = ++moves % 2 ? 0.48 : 0.49;
      return { t, value: args[0](t) };
    });
    try {
      const result = runPlasticCollapse()!.result;
      expect(result.historyUnavailable).toBe(true);
      expect(result.withheld).toBeFalsy();
      expect(result.collapseFactor).toBeCloseTo(1925 / 27, 9);
      expect(result.hinges).toEqual([]);
      expect(result.steps).toEqual([]);
      expect(moves).toBeGreaterThan(1);
    } finally { search.mockRestore(); }
  });

  it.each([[0.9995, true], [1.0005, true], [1, false]] as const)('qualifies the history when its endpoint differs from the certificate by a factor of %s', async (ratio, approximate) => {
    const original = wasm.plasticLimit2D;
    const limit = vi.spyOn(wasm, 'plasticLimit2D').mockImplementation((...args) => {
      const result = original(...args);
      return { ...result, lambda: result.lambda / ratio, lambdaUpper: result.lambdaUpper / ratio };
    });
    try {
      const { r } = await collapse('portal-frame');
      expect(Boolean(r.limit)).toBe(approximate);
    } finally { limit.mockRestore(); }
  });
});

it('known wrong result: #758 — a singular trial split retains the independently certified limit', async () => {
  historyStore.clear(); uiStore.analysisMode = '2d'; modelStore.clear();
  await modelStore.loadExample('portal-frame');
  const minimum = peaks.interiorMinimum;
  const solve = wasm.solve;
  let trial = false, failed = 0;
  const search = vi.spyOn(peaks, 'interiorMinimum').mockImplementation((...args) => {
    const result = minimum(...args);
    if (result && result.value < 0) trial = true;
    return result;
  });
  const elastic = vi.spyOn(wasm, 'solve').mockImplementation((input, session) => {
    if (trial) { failed++; throw new Error('singular stiffness'); }
    return solve(input, session);
  });
  try {
    const result = runPlasticCollapse()!.result;
    expect(failed).toBeGreaterThan(0);
    expect(result.historyUnavailable).toBe(true);
    expect(result.steps).toEqual([]);
    expect(result.collapseFactor).toBeCloseTo(1925 / 27, 9);
  } finally { search.mockRestore(); elastic.mockRestore(); }
});

it('known wrong result: #1927 — an ineffective rigid reference withholds the moved hinge history', async () => {
  historyStore.clear(); uiStore.analysisMode = '2d'; modelStore.clear();
  await modelStore.loadExample('portal-frame');
  const originalNodes = new Set(modelStore.buildSolverInput(false)!.nodes.keys());
  const rigidFields = new WeakSet<object>();
  const solve = wasm.solve;
  const elastic = vi.spyOn(wasm, 'solve').mockImplementation((input, session) => {
    const result = solve(input, session);
    for (const node of input.nodes.keys()) {
      if (originalNodes.has(node)) continue;
      const pieces = [...input.elements.values()].filter(e => e.nodeI === node || e.nodeJ === node);
      if (pieces.length !== 2 || pieces.some(e => e.nodeI === node ? e.hingeStart : e.hingeEnd)) continue;
      for (const ef of result.elementForces) {
        if (pieces.some(e => e.id === ef.elementId)) rigidFields.add(ef);
      }
    }
    return result;
  });
  const valueAt = diagrams.computeDiagramValueAt;
  let zeroReferences = 0;
  const reference = vi.spyOn(diagrams, 'computeDiagramValueAt').mockImplementation((...args) => {
    if (args[0] === 'moment' && rigidFields.has(args[2])) { zeroReferences++; return 0; }
    return valueAt(...args);
  });
  try {
    const result = runPlasticCollapse()!.result;
    expect(zeroReferences).toBeGreaterThan(0);
    expect(result.historyUnavailable).toBe(true);
    expect(result.withheld).toBeFalsy();
    expect(result.steps).toEqual([]);
    expect(result.hinges).toEqual([]);
    expect(result.collapseFactor).toBeCloseTo(1925 / 27, 9);
  } finally { reference.mockRestore(); elastic.mockRestore(); }
});

it('known wrong result: #1927 — unloading a span hinge restores the original member before the next increment', async () => {
  historyStore.clear(); uiStore.analysisMode = '2d'; modelStore.clear();
  await modelStore.loadExample('simply-supported');
  const input = modelStore.buildSolverInput(false)!;
  const expected = [...input.elements.values()].map(e => [e.id, e.nodeI, e.nodeJ]);
  let closed: number[][] | undefined, nodes: number[] | undefined, changedRotation = false;
  const build = kinematics.buildKinematics;
  const motion = vi.spyOn(kinematics, 'buildKinematics').mockImplementation((...args) => {
    const model = build(...args);
    if (changedRotation || args[1].length !== 1 || !(args[1][0].t > 0 && args[1][0].t < 1)) return model;
    changedRotation = true;
    return { ...model, rotation: model.rotation.map(row => row.map(value => -value)) };
  });
  const check = planar.analyzeKinematics;
  const watch = vi.spyOn(planar, 'analyzeKinematics').mockImplementation((work, ...args) => {
    if (changedRotation && !closed) {
      closed = [...work.elements.values()].map(e => [e.id, e.nodeI, e.nodeJ]);
      nodes = [...work.nodes.keys()];
    }
    return check(work, ...args);
  });
  try {
    runPlasticCollapse();
    expect(changedRotation).toBe(true);
    expect(closed).toEqual(expected);
    expect(nodes).toEqual([...input.nodes.keys()]);
  } finally { watch.mockRestore(); motion.mockRestore(); }
});

it.skip('known wrong result: #1927 — a load boundary beyond the physical peak cannot attract the portal hinge', async () => {
  historyStore.clear(); uiStore.analysisMode = '2d'; modelStore.clear();
  await modelStore.loadExample('portal-frame');
  const reference = modelStore.buildSolverInput(false)!;
  const mp = memberPlasticMoments(reference, runPlasticCollapse()!.mps);
  const beam = reference.elements.get(2)!;
  const a = reference.nodes.get(beam.nodeI)!, b = reference.nodes.get(beam.nodeJ)!;
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const station = length * 0.509;
  const loads = reference.loads.flatMap((load): typeof reference.loads => {
    if (load.type !== 'distributed' || load.data.elementId !== beam.id) return [load];
    expect(load.data.qJ).toBe(load.data.qI);
    return [{ ...load, data: { ...load.data, b: station } }, { ...load, data: { ...load.data, a: station } }];
  });
  const split = { ...reference, loads };
  for (const input of [reference, split]) {
    const history = plasticHistory2D(input, { mp: id => mp.get(id)!, np: () => Infinity });
    const hinge = history.hinges.find(h => h.elementId === beam.id && h.x > 0 && h.x < length);
    expect(hinge?.x).toBeCloseTo(length / 2, 9);
    expect(history.isMechanism).toBe(true);
    expect(history.collapseFactor).toBeCloseTo(1925 / 27, 9);
  }
});
