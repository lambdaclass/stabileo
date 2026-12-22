/**
 * The model sanity review through the app: deliberately broken models must each be caught, and
 * the repository's examples must come out with no errors.
 *
 * Every model is loaded and solved as the app does it, then reviewed by the engine through the
 * same adapter the Diagnostics panel uses (`model-sanity.ts`).
 */
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { readdirSync } from 'node:fs';
import { yieldToEventLoop } from '../../../__tests__/worker-yield';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store';
import { initSolver } from '../wasm-solver';
import { publishCombinations3D } from '../../store/active-results';
import { galleryExample } from '../../data/__tests__/gallery-examples';
import { runGlobalSolve } from '../live-calc';
import { CODE_EXAMPLES } from '../../templates/examples';
import { INTENTIONALLY_UNSOLVABLE } from '../../templates/fixture-index';
import { reviewModelSanity, sanityDiagnostics, type SanityReport } from '../model-sanity';
import { setLocale, t } from '../../i18n';

beforeAll(async () => { await initSolver(); });
afterAll(() => setLocale('en'));
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); resultsStore.clear(); });

/** Solve the open model as the app does: every case and combination, or a single solve. */
function solve(): void {
  const r = modelStore.solveCombinations3D(uiStore.includeSelfWeight, false, true);
  if (r && typeof r !== 'string') { publishCombinations3D(r); return; }
  const s = modelStore.solve3D(uiStore.includeSelfWeight, false, true);
  if (s && typeof s !== 'string') resultsStore.setResults3D(s);
}

function review(): SanityReport | null {
  const perCase = resultsStore.perCase3D;
  const out = reviewModelSanity({
    model: { ...(modelStore.model as any), loads: modelStore.loads as any, loadCases: modelStore.model.loadCases },
    perCase,
    single: perCase.size === 0 ? resultsStore.results3D : null,
    modal: resultsStore.modalResult3D,
    includeSelfWeight: uiStore.includeSelfWeight,
    leftHand: false,
  });
  // No structure to review: the model's own checks say why. Only a model with no members may get here.
  if (!out) { expect(modelStore.elements.size + modelStore.quads.size + modelStore.plates.size).toBe(0); return null; }
  return out.report;
}

const codes = (r: SanityReport | null) => (r?.findings ?? []).map((f) => f.code);
const summary = (r: SanityReport | null) => (r?.findings ?? []).map((f) => `${f.severity} ${f.code}: ${f.message}`).join('\n');

// ─── The repository's examples ───────────────────────────────────

/*
 * Warnings the examples raise, each one examined and kept because it is true of the model:
 * the review is right to say it, and the example is right to be as it is. A new warning on an
 * example fails here until it is examined and justified the same way.
 *
 * The multi-span sheds and the aircraft hangar read as buildings to the review: their braced bottom-chord plane (and
 * the runway beams on their brackets) sit as floors over columns. A steel shed's roof weighs well
 * under a building's 4 kN/m², so the weight band does not hold for them and the low weight is right.
 *
 * The bridge abutment's live case carries the live surcharge's sideways push on the wall, which
 * AASHTO LRFD 3.11.6.4 counts as live load (LS) beside the bearings' vertical reactions. The
 * machine foundation's live case is the machine's unbalanced force, a machinery live load (ASCE 7
 * 4.6) that pushes sideways as much as down.
 *
 * The timber frame house is a light-frame building: studs, joists and a tiled roof weigh about a
 * third of a concrete floor, so its gravity cases fall below the band concrete and steel buildings set.
 */
const JUSTIFIED_WARNINGS: Record<string, string[]> = {
  'pro-two-crane-shed': ['weight_per_area_low'],
  'pro-four-span-shed': ['weight_per_area_low'],
  'pro-aircraft-hangar': ['weight_per_area_low'],
  'pro-bridge-abutment': ['gravity_case_horizontal'],
  'pro-machine-foundation': ['gravity_case_horizontal'],
  'pro-timber-frame-house': ['weight_per_area_low'],
};

/*
 * Examples whose linear results are absurd, and which the review therefore reports as errors.
 * None: an example that is not a valid structure under its own loads is fixed, not pinned here.
 */
const KNOWN_ERRORS: Record<string, string[]> = {};

const fixtures = readdirSync('src/lib/templates/fixtures')
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.replace('.json', ''))
  .filter((f) => !INTENTIONALLY_UNSOLVABLE.has(f));

function expectOnly(id: string, r: SanityReport | null): void {
  const of = (sev: string) => (r?.findings ?? []).filter((f) => f.severity === sev).map((f) => f.code).sort();
  expect(of('error'), summary(r)).toEqual((KNOWN_ERRORS[id] ?? []).slice().sort());
  expect(of('warning'), summary(r)).toEqual((JUSTIFIED_WARNINGS[id] ?? []).slice().sort());
}

describe('repository examples: no errors but the known-broken, every warning justified', () => {
  it.each(Object.keys(CODE_EXAMPLES))('PRO example %s', async (id) => {
    await yieldToEventLoop();
    await galleryExample(id).load();
    await yieldToEventLoop();
    const outcome = await runGlobalSolve();
    await yieldToEventLoop();
    expect(outcome, outcome.ok ? undefined : outcome.error).toMatchObject({ ok: true, combinationsLeftOut: null });
    expectOnly(id, review());
  }, 600_000);

  it.each(fixtures)('fixture %s', async (id) => {
    await yieldToEventLoop();
    await modelStore.loadExample(id);
    await yieldToEventLoop();
    solve();
    await yieldToEventLoop();
    expectOnly(id, review());
  }, 600_000);
});

// ─── Broken models: each must be caught ──────────────────────────

/** A sound 3-storey steel building from the examples, solved. */
async function building(): Promise<void> {
  await modelStore.loadExample('3d-building');
}

describe('broken models are caught', () => {
  it('E in GPa typed as MPa', async () => {
    await building();
    for (const m of modelStore.materials.values()) modelStore.updateMaterial(m.id, { e: m.e / 1000 });
    solve();
    const r = review();
    const f = r?.findings.find((x) => x.code === 'modulus_implausible');
    expect(f?.severity, summary(r)).toBe('error');
    expect(f!.params.unit).toBe('GPa');
  });

  it('a gravity load in the wrong direction', async () => {
    await building();
    // Every vertical load component reversed, read by the load's own type.
    for (const l of modelStore.loads) {
      if (l.type === 'nodal3d') l.data.fz = -l.data.fz;
      else if (l.type === 'distributed3d') { l.data.qZI = -l.data.qZI; l.data.qZJ = -l.data.qZJ; }
      else if (l.type === 'pointOnElement3d') l.data.pz = -l.data.pz;
      else if (l.type === 'surface3d') l.data.q = -l.data.q;
    }
    uiStore.includeSelfWeight = false;
    solve();
    const r = review();
    expect(codes(r), summary(r)).toContain('gravity_upward');
  });

  it('self-weight left out of a building', async () => {
    await building();
    // The example's beam loads stand for its slabs, which outweigh its frame: with them the dead
    // case carries more than the frame weighs, and the frame's own weight is not missed. A
    // building whose dead case holds only finishes (a quarter of them) is one where it is.
    for (const l of modelStore.loads) {
      if (l.type === 'distributed3d' && (l.data.caseId ?? 1) === 1) { l.data.qZI /= 4; l.data.qZJ /= 4; }
    }
    uiStore.includeSelfWeight = false;
    if (modelStore.analysis?.selfWeight) modelStore.analysis.selfWeight = [];
    solve();
    const r = review();
    expect(codes(r).some((c) => c === 'self_weight_missing' || c === 'weight_per_area_low'), summary(r)).toBe(true);
  });

  it('geometry drawn in millimetres', async () => {
    await building();
    for (const n of modelStore.nodes.values()) modelStore.updateNode(n.id, n.x * 1000, n.y * 1000, (n.z ?? 0) * 1000);
    solve();
    const r = review();
    expect(codes(r), summary(r)).toContain('geometry_scale');
  });

  it('a structure that only just stands: supports on one line', async () => {
    await building();
    const sups = [...modelStore.supports.values()];
    const y0 = Math.min(...sups.map((s) => modelStore.nodes.get(s.nodeId)!.y));
    for (const s of sups) {
      if (modelStore.nodes.get(s.nodeId)!.y !== y0) modelStore.removeSupport(s.id);
      else modelStore.updateSupport(s.id, { type: 'pinned3d' } as never);
    }
    const r = review();
    expect(codes(r), summary(r)).toContain('supports_colinear');
  });

  it('says in the app\'s language what it found and what it could not check', async () => {
    await building();
    solve();
    const out = reviewModelSanity({
      model: { ...(modelStore.model as any), loads: modelStore.loads as any, loadCases: modelStore.model.loadCases },
      perCase: resultsStore.perCase3D, single: resultsStore.results3D, modal: null, includeSelfWeight: uiStore.includeSelfWeight, leftHand: false,
    })!;
    setLocale('es');
    const diags = sanityDiagnostics(out.report, out.shellKeys, t, 'es');
    const skipped = diags.find((d) => d.code === 'SANITY_NOT_CHECKED' && d.message.includes('análisis modal'));
    expect(skipped, diags.map((d) => d.message).join('\n')).toBeTruthy();
    expect(t('diag.tooltip.SANITY_NOT_CHECKED')).not.toBe('diag.tooltip.SANITY_NOT_CHECKED');
  });
});
