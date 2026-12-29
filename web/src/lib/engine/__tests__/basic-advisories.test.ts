import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { solveModal } from '../wasm-solver';
import type { StructuredDiagnostic } from '../types';

const FRAMES = ['portal-frame', 'two-story-frame', 'building-3story-dlw', 'frame-seismic', 'three-hinge-arch', 'thermal'];

type Diagnosed = { structuredDiagnostics?: Array<{ code: string; phase?: string }> } | null | undefined;
const knownIssues = (r: Diagnosed) => (r?.structuredDiagnostics ?? []).filter((d) => d.code === 'known_issue').map((d) => d.phase ?? '');
const secondOrder = (r: Diagnosed) => knownIssues(r).filter((p) => p.startsWith('LIN-SECOND-ORDER'));
const densities = () => new Map([...modelStore.materials].map(([id, m]) => [id, ((m.rho ?? 78.5) * 1000) / 9.81]));

async function load(name: string) {
  historyStore.clear();
  uiStore.analysisMode = '2d';
  modelStore.clear();
  await modelStore.loadExample(name);
}

beforeAll(() => { uiStore.analysisMode = '2d'; });
afterEach(() => { resultsStore.clear(); });

describe('second-order screen on the Basic 2D frames (#1551)', () => {
  it.each(FRAMES)('%s carries no second-order warning', async (name) => {
    await load(name);
    const single = modelStore.solve(false);
    expect(single).toBeTruthy();
    expect(typeof single).not.toBe('string');
    expect(secondOrder(single as Diagnosed)).toEqual([]);
    const combos = modelStore.solveCombinations(false);
    expect(combos && typeof combos !== 'string').toBe(true);
    if (!combos || typeof combos === 'string') return;
    expect([...combos.perCase.keys()]).toEqual(modelStore.loadCases.map(c => c.id));
    expect([...combos.perCombo.keys()]).toEqual(modelStore.combinations.map(c => c.id));
    for (const r of [...combos.perCase.values(), ...combos.perCombo.values(), combos.envelope.maxAbsResults]) {
      expect(r).toBeTruthy();
      expect(secondOrder(r as Diagnosed)).toEqual([]);
    }
  }, 60_000);

  it('the steel portal near its critical load (λ₁ ≈ 4) still warns', async () => {
    await load('portal-second-order');
    const single = modelStore.solve(false);
    expect(secondOrder(single as Diagnosed)).toContain('LIN-SECOND-ORDER');
    const combos = modelStore.solveCombinations(false);
    expect(combos && typeof combos !== 'string' && [...combos.perCombo].map(([id, r]) => [id, secondOrder(r)]))
      .toEqual([1, 2, 3, 4].map(id => [id, ['LIN-SECOND-ORDER']]));
  }, 60_000);
});

describe('rotary inertia in modal analysis (#370)', () => {
  const frames = FRAMES.map(name => ({
    name, scale: 1, deep: name === 'three-hinge-arch' ? [1, 2, 3, 4, 5, 6, 7, 8] : [],
  }));
  it.each([...frames, { name: 'three-hinge-arch', scale: 4, deep: [] }])(
    'known wrong result: #370 — $name at scale $scale identifies the deep frame members in its modal result',
    async ({ name, scale, deep }) => {
      await load(name);
      const input = modelStore.buildSolverInput(false)!;
      const nodes = new Map([...input.nodes].map(([id, n]) => [id, { ...n, x: n.x * scale, z: n.z * scale }]));
      const modal = solveModal({ ...input, nodes }, densities());
      expect(modal.modes.length).toBeGreaterThan(0);
      const gaps = ((modal.structuredDiagnostics ?? []) as StructuredDiagnostic[]).filter(d => d.phase === 'NL-DYNAMIC-GAPS');
      expect(gaps.map(d => [d.elementKind, d.elementIds])).toEqual(deep.length ? [['frame', deep]] : []);
      expect(knownIssues(modal as Diagnosed)).not.toContain('NL-UNCONVERGED-INCREMENT');
    }, 60_000,
  );

  it('#370 — modal WASM warns when slender members have no mode-specific bound', async () => {
    await load('portal-frame');
    const modal = solveModal(modelStore.buildSolverInput(false)!, densities());
    expect(knownIssues(modal as Diagnosed)).toContain('NL-DYNAMIC-MODES');
  });

  it('a deep beam (L/h = 3) still warns', async () => {
    await load('deep-beam-bar');
    const concrete = new Map([...modelStore.materials.keys()].map((id) => [id, 2500]));
    const modal = solveModal(modelStore.buildSolverInput(false)!, concrete);
    expect(knownIssues(modal as Diagnosed)).toContain('NL-DYNAMIC-GAPS');
    expect(knownIssues(modal as Diagnosed)).not.toContain('NL-UNCONVERGED-INCREMENT');
  }, 60_000);
});

describe('an advisory is shown once', () => {
  it('the results table shows the warning beside its numbers, as the canvas banner does (#1928)', async () => {
    await load('portal-frame');
    const clean = modelStore.solve(false);
    expect(typeof clean).not.toBe('string');
    const warned = { ...(clean as object), structuredDiagnostics: [{ code: 'known_issue', severity: 'warning', phase: 'NL-3', value: 426, message: 'ENGINE' }] };
    resultsStore.setResults(warned as never);
    expect(resultsStore.knownIssues.messages.join(' ')).toContain('#426');
    const { default: ResultsTable } = await import('../../../components/tables/ResultsTable.svelte');
    const html = render(ResultsTable).body;
    const { default: Banner } = await import('../../../components/ContainmentBanner.svelte');
    const banner = render(Banner, { props: { disposition: resultsStore.knownIssues, preserveModel: true } }).body;
    expect(banner.match(/#426/g)).toHaveLength(1);
    expect(html.match(/#426/g)?.length ?? 0).toBe(__PUBLIC_FEATURES__.proPlatesUnified ? 0 : 1);
    expect(html.includes('role="alert"')).toBe(!__PUBLIC_FEATURES__.proPlatesUnified);
  }, 60_000);

  it('the Advanced panel keeps the published warning in view (#1928)', async () => {
    await load('portal-frame');
    const clean = modelStore.solve(false);
    expect(typeof clean).not.toBe('string');
    resultsStore.setResults({ ...(clean as object), structuredDiagnostics: [{ code: 'known_issue', severity: 'warning', phase: 'NL-3', value: 426, message: 'ENGINE' }] } as never);
    expect(resultsStore.knownIssues.messages.join(' ')).toContain('#426');
    await (await import('../../course/load-course')).loadCourse();
    const { default: Advanced } = await import('../../../components/toolbar/ToolbarAdvanced.svelte');
    const html = render(Advanced).body;
    expect(html).toContain('button');
    expect(html.includes('#426')).toBe(!__PUBLIC_FEATURES__.proPlatesUnified);
  });
});
