import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store';
import { initSolver, solveModal3D } from '../wasm-solver';
import { dynamicInput } from '../../store/dynamic-input';
import { spectralCaseResults } from '../../store/spectral-cases';
import { G } from '../spectral-case';
import { inclinePatch } from '../../model/edit/support-incline';
import type { AnalysisResults3D } from '../types-3d';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); uiStore.analysisMode = 'pro'; });

const SA = 0.4;
type Foot = (node: number, i: number) => void;
const fixed: Foot = (n) => { modelStore.addSupport(n, 'fixed3d' as never); };

/** Two storeys of 6 m × 4 m whose floors keep their shape: by a diaphragm, or by weightless bars as good as rigid. */
function building(tie: 'diaphragm' | 'bars' | 'none', foot: Foot = fixed) {
  const grid = [0, 3, 6].map((z) => [[0, 0], [6, 0], [6, 4], [0, 4]].map(([x, y]) => modelStore.addNode(x!, y!, z)));
  for (const s of [0, 1]) for (let i = 0; i < 4; i++) {
    modelStore.addElement(grid[s]![i]!, grid[s + 1]![i]!, 'frame');
    modelStore.addElement(grid[s + 1]![i]!, grid[s + 1]![(i + 1) % 4]!, 'frame');
  }
  grid[0]!.forEach(foot);
  const rigid = tie === 'bars' ? stiff(1e-9) : null;
  for (const floor of grid.slice(1)) {
    if (tie === 'diaphragm') modelStore.addConstraint({ type: 'diaphragm', masterNode: floor[0]!, slaveNodes: floor.slice(1), plane: 'XY' } as never);
    if (rigid) for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) bar(floor[i]!, floor[j]!, rigid);
  }
  modelStore.setDynamics({ spectra: [{ id: 1, name: 'flat', ordinate: 'Sa', unit: 'g', interpolation: 'linear', points: [[0, SA], [5, SA]] }] });
  return grid;
}

/** Rigid in its length and in the plane of a floor; across it and in torsion, `across` (m⁴). */
function stiff(across = 1) {
  const material = modelStore.addMaterial({ name: 'rigid', e: 2e8, nu: 0.3, rho: 0 } as never);
  const section = modelStore.addSection({ name: 'rigid', a: 1, iz: 1, iy: across, j: across } as never);
  return { material, section };
}
function bar(i: number, j: number, { material, section }: ReturnType<typeof stiff>) {
  const id = modelStore.addElement(i, j, 'frame');
  modelStore.updateElementMaterial(id, material); modelStore.updateElementSection(id, section);
  return id;
}

function spectral(x: number, y: number) {
  const id = modelStore.addLoadCase('E', 'E');
  modelStore.updateLoadCaseFields(id, { spectral: { source: { kind: 'user', spectrumId: 1 }, factors: { x, y, z: 0 }, rule: 'cqc', xi: 0.05, scale: 1 } as never });
  const r = spectralCaseResults();
  if (typeof r === 'string') throw new Error(r);
  return r.results.get(id)!;
}
const modes = (n = 12) => {
  const d = dynamicInput(), r = solveModal3D(d.input, d.densities, n) as unknown as { modes: Array<Record<'period' | 'massRatioX' | 'massRatioY', number>>; totalMass: number; cumulativeMassRatioX: number; cumulativeMassRatioY: number } | string;
  if (typeof r === 'string') throw new Error(r);
  return r;
};
const force = (r: AnalysisResults3D, id: number) => r.elementForces.find((f) => f.elementId === id)!;
const reaction = (r: AnalysisResults3D, node: number) => r.reactions.find((x) => x.nodeId === node)!;
function sameReactions(got: AnalysisResults3D, want: AnalysisResults3D, nodes: number[]) {
  for (const keys of [['fx', 'fy', 'fz'], ['mx', 'my', 'mz']] as const) {
    const scale = Math.max(...want.reactions.flatMap((r) => keys.map((k) => Math.abs(r[k]))));
    for (const n of nodes) for (const k of keys) near(reaction(got, n)[k], reaction(want, n)[k], 1e-2, scale);
  }
}
/** Sizes only: a spectral value takes the sign of the mode that moves it most, and two modes can be that close. */
const near = (got: number, want: number, rel: number, scale = Math.abs(want)) => expect(Math.abs(Math.abs(got) - Math.abs(want))).toBeLessThanOrEqual(rel * scale + 1e-9);

describe('the mass that moves with each mode, with the floors tied', () => {
  it('is the mass of the same floors held by bars, and never more than there is', () => {
    building('diaphragm');
    const tied = modes();
    modelStore.clear(); building('bars');
    const bars = modes();
    near(tied.modes[0]!.period, bars.modes[0]!.period, 2e-3);
    near(tied.cumulativeMassRatioX, bars.cumulativeMassRatioX, 5e-3); near(tied.cumulativeMassRatioY, bars.cumulativeMassRatioY, 5e-3);
    for (const total of [tied.cumulativeMassRatioX, tied.cumulativeMassRatioY]) { expect(total).toBeGreaterThan(0.8); expect(total).toBeLessThanOrEqual(1 + 1e-9); }
  });
});

describe('a response-spectrum case with the floors tied', () => {
  it.each([['X', 1, 0], ['Y', 0, 1], ['both', 1, 0.3]] as const)('%s: forces and reactions of the same floors held by bars', (_name, x, y) => {
    const grid = building('diaphragm');
    const tied = spectral(x, y);
    modelStore.clear(); building('bars');
    const bars = spectral(x, y);
    sameReactions(tied, bars, grid[0]!);
    for (const keys of [['nStart', 'vyStart', 'vzStart'], ['myStart', 'mzStart', 'myEnd', 'mzEnd']] as const) {
      const columns = [1, 3, 5, 7];
      const scale = Math.max(...columns.flatMap((id) => keys.map((k) => Math.abs(force(bars, id)[k]))));
      for (const id of columns) for (const k of keys) near(force(tied, id)[k], force(bars, id)[k], 1e-2, scale);
    }
  });

  it('the base shear is the mass of the modes under the spectrum', () => {
    const grid = building('diaphragm');
    const r = spectral(1, 0), m = modes(40);
    const shear = Math.abs(grid[0]!.reduce((s, n) => s + reaction(r, n).fx, 0));
    near(shear, SA * G * m.totalMass * Math.max(...m.modes.map((x) => x.massRatioX)), 0.06);
  });

  it('a foot on springs or on an inclined roller under tied floors takes what it takes under held ones', () => {
    const foot: Foot = (n, i) => {
      if (i === 0) modelStore.addSupport(n, 'spring3d' as never, { kx: 4e4, ky: 3e4, kz: 6e4, krx: 2e3, kry: 2e3, krz: 2e3 });
      else if (i === 1) modelStore.updateSupport(modelStore.addSupport(n, 'pinned3d' as never), inclinePatch({ type: 'pinned3d' }, [0.6, 0, 0.8]) as never);
      else fixed(n, i);
    };
    const grid = building('diaphragm', foot);
    const tied = spectral(1, 0.3);
    modelStore.clear(); building('bars', foot);
    const bars = spectral(1, 0.3);
    sameReactions(tied, bars, grid[0]!);
    expect(Math.abs(reaction(tied, grid[0]![0]!).fx)).toBeGreaterThan(0);
  });
});

describe('a column whose support is off its axis', () => {
  const LEVER = 0.5;
  function column(linked: boolean) {
    const foot = modelStore.addNode(LEVER, 0, 0), head = modelStore.addNode(LEVER, 0, 4), support = linked ? modelStore.addNode(0, 0, 0) : foot;
    modelStore.addSupport(support, 'fixed3d' as never);
    const shaft = modelStore.addElement(foot, head, 'frame');
    if (linked) modelStore.addConstraint({ type: 'rigidLink', masterNode: support, slaveNode: foot, dofs: [0, 1, 2, 3, 4, 5] } as never);
    modelStore.setDynamics({ spectra: [{ id: 1, name: 'flat', ordinate: 'Sa', unit: 'g', interpolation: 'linear', points: [[0, SA], [5, SA]] }] });
    return { support, shaft };
  }

  it('the support takes what comes through the link, and its lever', () => {
    const { support, shaft } = column(true);
    const linked = spectral(0, 1);
    modelStore.clear();
    const own = column(false);
    const r = reaction(linked, support), want = reaction(spectral(0, 1), own.support);
    expect(Math.abs(want.fy)).toBeGreaterThan(0);
    near(want.mz, 0, 0);
    for (const k of ['fx', 'fy', 'fz', 'mx'] as const) near(r[k], want[k], 1e-6);
    near(r.mz, LEVER * r.fy, 1e-6);
    near(r.fy, Math.hypot(force(linked, shaft).vyStart, force(linked, shaft).vzStart), 1e-6);
  });
});
