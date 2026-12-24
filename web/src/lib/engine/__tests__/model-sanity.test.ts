/**
 * The model sanity review through the app: deliberately broken models must each be caught, and
 * the repository's examples must come out with no errors.
 *
 * Every model is loaded and solved as the app does it, then reviewed by the engine through the
 * same adapter the Diagnostics panel uses (`model-sanity.ts`).
 */
import { describe, it, expect } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { yieldToEventLoop } from '../../../__tests__/worker-yield';
import { CODE_EXAMPLES } from '../../templates/examples';
import { reviewModelSanity, sanityDiagnostics } from '../model-sanity';
import { setLocale, t } from '../../i18n';
import { sanitySetup, solve, review, codes, summary, fixtures, expectOnly, examplePart, EXAMPLE_PARTS } from './model-sanity-fixture';

sanitySetup();

describe('repository examples: no errors but the known-broken, every warning justified', () => {
  it('the example files take every example once (model-sanity-examples-*.test.ts)', () => {
    const parts = Array.from({ length: EXAMPLE_PARTS }, (_, k) => examplePart(k)).flat();
    expect(parts.slice().sort()).toEqual(Object.keys(CODE_EXAMPLES).sort());
  });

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
