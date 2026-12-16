import native from '../../../../../../research/numerical-methods/riks-crisfield/reference-results/native-results.json';
import validation from '../../../../../../research/numerical-methods/riks-crisfield/VALIDATION.json';
import { nativeReplay } from '../replay';
import { measuredLimitFrame, compareFrameRun, passesLimit, type ComparisonCheck } from '../benchmark';
import { describe, expect, it } from 'vitest';
import caseData from '../../../../../../research/numerical-methods/riks-crisfield/reference-results/arc_length_snap_through.json';
import { axialRigidity, compareRun, comparisonHeadline, DEFAULT_PARAMETERS, inputFor, limitPoint, referencePath, type BenchmarkRun, type CaseFile } from '../benchmark';

const data = caseData as CaseFile;
const toggle = data.cases.find((c) => c.id === 'shallow-toggle')!;

describe('Riks–Crisfield closed-form benchmark', () => {
  it('matches the shared exact limit point', () => {
    const limit = limitPoint(toggle.geometry.halfSpan, toggle.geometry.rise, axialRigidity(toggle), toggle.apex.referenceLoad);
    expect(limit.displacement).toBeCloseTo(toggle.reference.upperLimit.displacement, 12);
    expect(limit.load).toBeCloseTo(toggle.reference.upperLimit.load, 10);
    expect(limit.loadFactor).toBeCloseTo(toggle.reference.upperLimit.loadFactor, 12);
  });

  it('changes rise, load direction and arc step without altering the base case', () => {
    const original = structuredClone(toggle.input);
    const parameters = { ...DEFAULT_PARAMETERS(toggle), riseSpan: 0.04, direction: 'upward' as const, initialDs: 0.025 };
    const input = inputFor(toggle, parameters);
    expect(input.solver.nodes[String(toggle.apex.nodeId)].z).toBeCloseTo(0.16, 12);
    expect(input.solver.loads[0].data.fz).toBe(50);
    expect(input.initialDs).toBe(0.025);
    expect(toggle.input).toEqual(original);
  });

  it('places the exact limit on the reference curve', () => {
    const points = referencePath(toggle);
    const limit = toggle.reference.upperLimit;
    expect(points.some(([x, y]) => Math.abs(x - limit.displacement) < 1e-12 && Math.abs(y - limit.load) < 1e-8)).toBe(true);
    expect(Math.min(...points.map((p) => p[0]))).toBeLessThan(0);
    expect(Math.max(...points.map((p) => p[0]))).toBeGreaterThan(limit.displacement);
  });

  it('does not claim a limit when a sampled path ends at the peak', () => {
    const replay = nativeReplay(toggle);
    const run: BenchmarkRun = { ...replay, frames: replay.frames.slice(0, 2) };
    const checks = compareRun(toggle, run);
    expect(checks[0].passed).toBe(false);
    expect(checks[1].passed).toBe(false);
    expect(checks[2].passed).toBe(true);
    expect(checks[0].error).toBeNaN();
  });

  it('uses the first load reversal, not later post-snap hardening, as the limit', () => {
    const limit = toggle.reference.upperLimit;
    const frame = (step: number, displacement: number, load: number) => ({ step, displacement, load, loadFactor: load / toggle.apex.referenceLoad, iterations: 3, converged: true, displacements: [] });
    const run: BenchmarkRun = {
      caseId: toggle.id,
      parameters: DEFAULT_PARAMETERS(toggle),
      frames: [frame(1, limit.displacement * 0.95, limit.load * 0.995), frame(2, limit.displacement, limit.load), frame(3, limit.displacement * 1.2, 0), frame(4, limit.displacement * 1.4, limit.load * 2)],
      converged: true,
      totalIterations: 12,
      finalLoadFactor: limit.loadFactor * 2,
    };
    const observed = compareRun(toggle, run)[0].observed;
    expect(observed).toBeGreaterThanOrEqual(limit.load);
    expect(observed).toBeLessThan(limit.load * 1.05);
  });

  it('reports an unreached limit instead of passing it', () => {
    const run: BenchmarkRun = { caseId: toggle.id, parameters: DEFAULT_PARAMETERS(toggle), frames: [], converged: false, totalIterations: 0, finalLoadFactor: 0 };
    const checks = compareRun(toggle, run);
    expect(checks[0].reached).toBe(false);
    expect(checks[0].passed).toBe(false);
    expect(checks[0].observed).toBeNaN();
    expect(comparisonHeadline(checks)).toContain('0/3 pass');
  });
});

it('requires a converged reversal for truncated and failed paths', () => {
  const c = data.cases[1];
  const replay = nativeReplay(c);
  const peak = measuredLimitFrame(replay.frames)!;
  const i = replay.frames.indexOf(peak);
  for (const frames of [replay.frames.slice(0, i + 1), replay.frames.slice(0, i + 2).map((f, j) => j === i + 1 ? { ...f, converged: false } : f)]) {
    const checks = compareRun(c, { ...replay, frames });
    expect(checks[0].reached).toBe(false);
    expect(checks[0].error).toBeNaN();
    expect(checks[1].error).toBeNaN();
    expect(comparisonHeadline(checks)).not.toContain('100.0%');
  }
  const descending = replay.frames.slice(i, i + 2);
  expect(measuredLimitFrame(descending)).toBeNull();
  expect(compareRun(c, { ...replay, frames: descending })[0].reached).toBe(false);
  expect(measuredLimitFrame(replay.frames.slice(i))).not.toBe(peak);
  const duplicated = [replay.frames[i], { ...replay.frames[i] }, ...replay.frames.slice(i + 1, i + 3)];
  const plateau = [replay.frames[i - 1], replay.frames[i], { ...replay.frames[i], displacement: (replay.frames[i].displacement + replay.frames[i + 1].displacement) / 2 }, ...replay.frames.slice(i + 1)];
  expect(measuredLimitFrame(plateau)).toBe(replay.frames[i]);
  expect(compareRun(c, { ...replay, frames: plateau })[0].reached).toBe(true);
  expect(measuredLimitFrame(duplicated)).toBeNull();
  expect(compareRun(c, { ...replay, frames: duplicated })[0].reached).toBe(false);
  expect(compareRun(c, replay).every(c => c.passed)).toBe(true);
});

type ArcFrame = { loadFactor: number; displacements: { ux: number; uz: number; ry: number }[] };

function displacementNorm(displacements: ArcFrame['displacements'], length: number): number {
  return Math.sqrt(displacements.reduce((sum, d) => sum + d.ux ** 2 + d.uz ** 2 + (length * d.ry) ** 2, 0));
}

function modelLength(nodes: { x: number; z: number }[]): number {
  const center = nodes.reduce((p, n) => ({ x: p.x + n.x / nodes.length, z: p.z + n.z / nodes.length }), { x: 0, z: 0 });
  return Math.max(...nodes.map(n => Math.hypot(n.x - center.x, n.z - center.z)));
}

function arcRadius(frames: ArcFrame[], index: number, length: number, scale: number): number {
  const previous = frames[index - 1], current = frames[index];
  const delta = current.displacements.map((d, i) => ({ ux: d.ux - previous.displacements[i].ux, uz: d.uz - previous.displacements[i].uz, ry: d.ry - previous.displacements[i].ry }));
  return Math.hypot(displacementNorm(delta, length) / scale, current.loadFactor - previous.loadFactor);
}

it('checks every displayed metric and replay number against native evidence', () => {
  for (const c of data.cases) {
    const run = nativeReplay(c);
    const source = native.cases.find(n => n.id === c.id)!;
    const summary = validation.caseSummaries.find(n => n.caseId === c.id)!;
    expect(run.totalIterations).toBe(source.totalIterations);
    expect(run.finalLoadFactor).toBe(source.finalLoadFactor);
    expect(run.converged).toBe(source.converged);
    expect(run.frames).toHaveLength(summary.steps);
    const length = modelLength(Object.values(c.input.solver.nodes));
    const displacementScale = displacementNorm(source.frames[0].displacements, length) / source.frames[0].loadFactor;
    expect(displacementScale).toBeGreaterThan(0);
    for (const [i, f] of run.frames.entries()) {
      const expected = source.frames[i];
      expect(f.step).toBe(expected.step);
      expect(f.iterations).toBe(expected.iterations);
      expect(f.converged).toBe(expected.converged);
      expect(f.loadFactor).toBe(expected.loadFactor);
      expect(f.load).toBe(expected.loadFactor * c.apex.referenceLoad);
      expect(f.displacement).toBe(-expected.displacements.find(d => d.nodeId === c.apex.nodeId)!.uz);
      expect(f.displacements).toEqual(expected.displacements.toSorted((a,b) => a.nodeId-b.nodeId).flatMap(d => [d.ux,d.uz]));
      if (i > 0) {
        const radius = arcRadius(source.frames, i, length, displacementScale);
        if (c.input.minDs === c.input.maxDs) expect(radius).toBeCloseTo(c.input.initialDs, 8);
        else expect(radius).toBeLessThanOrEqual(c.input.maxDs + 1e-10);
      }
    }
    const checks = c.id === 'shallow-toggle' ? compareFrameRun(c, run) : compareRun(c, run);
    expect(checks.at(-1)!.error).toBeCloseTo(summary.maxEquilibriumPathError, 12);
    expect(checks.every(check => check.passed)).toBe(true);
    if (c.id !== 'shallow-toggle') {
      expect(checks[0].observed).toBeCloseTo(summary.measuredLimitLoad!, 8);
      expect(checks[1].observed).toBeCloseTo(summary.measuredLimitDisplacement!, 12);
      expect(checks[0].error).toBeCloseTo(summary.limitLoadRelativeError!, 12);
      expect(checks[1].error).toBeCloseTo(summary.limitDisplacementRelativeError!, 12);
    }
  }
});

it('headlines a passed upper limit only when the reversal is reached and every check is within tolerance', () => {
  const check = (passed: boolean, reached = true): ComparisonCheck => ({ id: 'limit-load', label: '', reference: 1, observed: 1, error: 0, tolerance: 1e-3, passed, reached });
  expect(passesLimit([check(true), check(true)])).toBe(true);
  expect(passesLimit([check(false), check(true)])).toBe(false);
  expect(passesLimit([check(true, false), check(true, false)])).toBe(false);
  expect(passesLimit([])).toBe(false);
});
