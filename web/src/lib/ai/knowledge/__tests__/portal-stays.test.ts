import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import '../../../store/index';
import { ensureLocale, setLocale, t } from '../../../i18n';
import { uiStore } from '../../../store';
import { modelStore } from '../../../store/model.svelte';
import { steelSheetCode } from '../../../store/steel-sheets.svelte';
import { buildSheet } from '../../../steel-sheets/sheet';
import { runGlobalSolve } from '../../../engine/live-calc';
import { initSolver } from '../../../engine/wasm-solver';
import { memberFlanges } from '../../../engine/steel/flange-bracing';
import { memberLengths } from '../../../engine/steel/unbraced-length';
import type { ShedParams } from '../../../engine/generators/shed';
import { placeGenerated } from '../../generated-place';
import { parseShed, type GeneratedSpec } from '../../capabilities/parametric';
import { parametricToolDefinitions } from '../../capabilities/parametric-tools';
import type { OptionResult } from '../../../review/compare-run';
import { parseBrief } from '../brief';
import { knowledgeFor, plainAlternative, rankedDigest, rankResults, type Alternative } from '../alternatives';
import { hasStays, hypothesisKeys, optionToUse } from '../option-facts';
import { hypothesisLines } from '../card-text';

const PLACED = '2026-12-28T00:00:00Z';
const seed = Number(process.env.FC_SEED ?? 20261228);

beforeAll(async () => { await initSolver(); await ensureLocale('en'); setLocale('en'); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); });

const brief = (more: Record<string, unknown> = {}) => parseBrief({ kind: 'shed', span_m: 16, length_m: 12, clear_height_m: 6, spacing_m: 6, live_load: 0.5, dead_load: 0.25, ...more });
const portalOf = (alternatives: readonly Alternative[], stays = true): Alternative => alternatives.find((a) => (a.spec.params as ShedParams).truss.kind === 'rolledPortal' && hasStays(a.spec) === stays)!;
const withStays = (spec: GeneratedSpec, rafterStays: boolean, profiles = spec.profiles): GeneratedSpec => {
  const params = spec.params as ShedParams;
  return { ...spec, profiles, params: { ...params, truss: { ...params.truss, rafterStays } } };
};

/** The elements of the first frame's slopes: in its plane, neither upright nor level. */
const rafters = () => [...modelStore.elements.values()].filter((e) => {
  const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
  return Math.abs(a.y - b.y) < 1e-9 && Math.abs(a.x - b.x) > 1e-6 && Math.abs((a.z ?? 0) - (b.z ?? 0)) > 1e-6;
});

describe('stays from the purlins to the inner flange of a solid-web rafter', () => {
  it('hold the inner flange at every purlin, and only when they are there', () => {
    fc.assert(fc.property(fc.integer({ min: 12, max: 36 }), fc.integer({ min: 5, max: 20 }), fc.integer({ min: 2, max: 9 }), fc.boolean(), (span, slopePct, panels, monopitch) => {
      const run = monopitch ? span : span / 2, rise = (run * slopePct) / 100, slope = Math.hypot(run, rise);
      for (const stays of [true, false]) {
        modelStore.clear();
        const { spec } = parseShed({ span_m: span, bay_m: 6, frames: 2, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'rolledPortal', rise_m: rise, panels_per_half: panels, monopitch, flange_stays: stays }, interpretation: 'x' });
        placeGenerated(spec, PLACED);
        const flanges = memberFlanges(modelStore.model, memberLengths(modelStore.model));
        const of = rafters();
        expect(of).toHaveLength(2 * panels * (monopitch ? 1 : 2));
        for (const e of of) {
          expect(flanges.get(e.id)!.bottom.Lb).toBeCloseTo(stays ? slope / panels : slope, 6);
          expect(flanges.get(e.id)!.top.Lb).toBeCloseTo(slope / panels, 6);
          expect(flanges.get(e.id)!.bottom.source).toBe(stays ? 'assumed' : 'declared');
        }
      }
    }), { numRuns: Number(process.env.FC_RUNS ?? 12), seed });
  }, 60_000);

  it('are told only where the generator stands them', () => {
    for (const purlins of [true, false]) for (const panels of [1, 3]) for (const flange_stays of [true, false]) {
      modelStore.clear();
      const { spec } = parseShed({ span_m: 16, bay_m: 6, frames: 2, clear_height_m: 6, purlins, columns: { kind: 'solid' }, truss: { kind: 'rolledPortal', rise_m: 1, panels_per_half: panels, flange_stays }, interpretation: 'x' });
      placeGenerated(spec, PLACED);
      expect(hasStays(spec), JSON.stringify({ purlins, panels, flange_stays })).toBe([...modelStore.elements.values()].some((e) => e.bracing?.bottom === 'stays'));
    }
  });

  it('are what makes a light rafter hold: the same portal, the same forces, fails without them', async () => {
    const portal = portalOf(knowledgeFor(brief()).alternatives), profiles = { ...portal.spec.profiles, rafter: 'IPE 300', column: 'IPE 330' };
    const read = async (stays: boolean) => {
      modelStore.clear();
      placeGenerated(withStays(portal.spec, stays, profiles), PLACED);
      expect(await runGlobalSolve()).toMatchObject({ ok: true });
      const ids = new Set(rafters().map((e) => e.id));
      const rows = buildSheet(steelSheetCode()).groups.flatMap((g) => g.members).filter((m) => ids.has(m.elementId)).flatMap((m) => m.rows);
      const bending = rows.filter((r) => r.clause === 'F.2').map((r) => ({ ratio: r.ratio!, moment: Number(/Mu = ([\d.]+)/.exec((r.derivation ?? []).join('\n'))?.[1]) }));
      return bending.reduce((a, b) => (b.ratio > a.ratio ? b : a));
    };
    const held = await read(true), free = await read(false);
    expect(held.ratio).toBeLessThan(1);
    expect(free.ratio).toBeGreaterThan(1.2);
    expect(free.moment).toBeCloseTo(held.moment, 2);
  }, 60_000);

  it('are one of two portals offered, the other without them, both when the study covers the request and when only the rules do', () => {
    const studied = knowledgeFor(brief({ span_m: 24, length_m: 36, live_load: 1, dead_load: 0.35 })), ruled = knowledgeFor(brief({ span_m: 24, roof_slope_deg: 45 }));
    expect([studied.atlas.inDomain, ruled.atlas.inDomain]).toEqual([true, false]);
    for (const k of [studied, ruled]) {
      const free = portalOf(k.alternatives, false), stayed = portalOf(k.alternatives);
      expect(k.alternatives.indexOf(stayed)).toBe(k.alternatives.indexOf(free) + 1);
      expect(free.call.input).toMatchObject({ truss: { kind: 'rolledPortal' } });
      expect((free.call.input.truss as Record<string, unknown>).flange_stays).toBeUndefined();
      expect({ ...stayed.call.input, interpretation: '', truss: { ...(stayed.call.input.truss as object), flange_stays: undefined } }).toEqual({ ...free.call.input, interpretation: '', truss: { ...(free.call.input.truss as object), flange_stays: undefined } });
    }
  });

  it('are said wherever the option is read, and a plain portal does not claim them', () => {
    const b = brief(), k = knowledgeFor(b), portal = portalOf(k.alternatives);
    expect(hasStays(portal.spec)).toBe(true);
    expect(portal.label).toContain('stays');
    expect(portal.call.input).toMatchObject({ truss: { kind: 'rolledPortal', flange_stays: true } });
    expect(hypothesisKeys([portal])).toEqual(['knowledge.tubeJoints', 'generator.assume.rafterStays']);
    expect(hypothesisKeys(k.alternatives.filter((a) => a !== portal))).toEqual(['knowledge.tubeJoints']);
    expect(hypothesisLines(b, { ...k, alternatives: [portal] })).toContain(t('generator.assume.rafterStays'));
    expect(placeGenerated(portal.spec, PLACED).assumptionKeys).toContain('generator.assume.rafterStays');

    const result = { label: portal.label, summary: '', kg: 1, perM2: 1, code: steelSheetCode(), worst: null, deflection: null, converged: false, unresolved: [], pending: 1, snapshot: modelStore.snapshot() } as unknown as OptionResult;
    expect(rankedDigest([portal], [result], rankResults([result], 'weight'), 'weight')).toContain('stay that is not in the model');

    expect(hypothesisKeys([plainAlternative(b)])).toEqual([]);
    const asked = parseShed({ span_m: 16, bay_m: 6, frames: 2, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'rolledPortal' }, interpretation: 'x' });
    expect(hasStays(asked.spec)).toBe(false);
    const told = parametricToolDefinitions(true, {}).find((d) => d.name === portal.call.name)!.input_schema as unknown as { properties: { truss: { properties: Record<string, { description?: string }> } } };
    expect(told.properties.truss.properties.flange_stays!.description).toContain('to be detailed');
  });

  it('are never what the button builds: with the fewest joints asked for it takes the portal that stands without them', () => {
    const b = brief({ objective: 'joints' }), k = knowledgeFor(b);
    const taken = k.alternatives[optionToUse(k.alternatives, b.objective).index]!;
    expect((taken.spec.params as ShedParams).truss.kind).toBe('rolledPortal');
    expect(hasStays(taken.spec)).toBe(false);
    expect(hypothesisLines(b, k)).not.toContain(t('generator.assume.rafterStays'));
  });

  it('go with the purlins: a joint nothing frames into holds neither flange, and a rafter without purlins has none', () => {
    placeGenerated(portalOf(knowledgeFor(brief()).alternatives).spec, PLACED);
    const read = () => memberFlanges(modelStore.model, memberLengths(modelStore.model));
    const rafter = rafters()[1]!;
    const along = new Set(rafters().map((e) => e.id)), before = read().get(rafter.id)!;
    expect([before.bottom.source, before.bottom.Lb]).toEqual(['assumed', expect.closeTo(before.top.Lb, 6)]);
    for (const e of [...modelStore.elements.values()]) if (!along.has(e.id) && (e.nodeI === rafter.nodeI || e.nodeJ === rafter.nodeI)) modelStore.removeElement(e.id);
    const after = read().get(rafter.id)!;
    expect(after.bottom.Lb).toBeCloseTo(after.top.Lb, 6);
    expect(after.bottom.Lb).toBeGreaterThan(1.5 * before.bottom.Lb);

    modelStore.clear();
    const { spec } = parseShed({ span_m: 16, bay_m: 6, frames: 2, clear_height_m: 6, columns: { kind: 'solid' }, purlins: false, truss: { kind: 'rolledPortal', panels_per_half: 4, flange_stays: true }, interpretation: 'x' });
    expect(placeGenerated(spec, PLACED).assumptionKeys).not.toContain('generator.assume.rafterStays');
    const bare = read(), slope = Math.hypot(8, (spec.params as ShedParams).truss.riseM);
    for (const e of rafters()) expect(bare.get(e.id)!.bottom).toMatchObject({ source: 'declared', Lb: expect.closeTo(slope, 6) });
  });

  it('stay in the model\'s own record with every other hypothesis it was built on', () => {
    const { assumptionKeys } = placeGenerated(portalOf(knowledgeFor(brief()).alternatives).spec, PLACED);
    expect(modelStore.model.provenance).toMatchObject({ assumptionsAreKeys: true, assumptions: assumptionKeys });
    expect(assumptionKeys).toEqual(expect.arrayContaining(['generator.assume.rafterStays', 'knowledge.tubeJoints']));
  });
});
