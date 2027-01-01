import { describe, expect, it } from 'vitest';
import '../../../store/index';
import { uiStore } from '../../../store';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import { OBJECTIVES, parseBrief } from '../brief';
import { ensureLocale, setLocale } from '../../../i18n';
import { asCompareSpec, estimateSeconds, knowledgeFor, optimizeAlternatives, plainAlternative, rankResults, rankRows, rankedDigest } from '../alternatives';
import type { DesignBasis } from '../predimension';
import { runComparison, type OptionResult } from '../../../review/compare-run';
import { placeGenerated } from '../../generated-place';
import { runGlobalSolve } from '../../../engine/live-calc';
import { buildSheet } from '../../../steel-sheets/sheet';
import { steelSheetCode } from '../../../store/steel-sheets.svelte';

const S275: DesignBasis = { loadCode: 'cirsoc-101-2025', steelCode: 'cirsoc-301-2018', steelFyMPa: 275, steelGradeId: 'en-s275' };
const truss = parseBrief({ kind: 'truss', span_m: 12, spacing_m: 6, live_load: 0.5, dead_load: 0.35, interpretation: 'x' });

describe('knowledge for a brief', () => {
  it('reads a brief, with defaults for what it leaves out', () => {
    expect(parseBrief({ kind: 'shed', span_m: 20, length_m: 40 })).toMatchObject({ kind: 'shed', spanM: 20, lengthM: 40, clearHeightM: 6, liveKnM2: 0.96, deadKnM2: 0.25, deflection: 300, objective: 'weight' });
    expect(() => parseBrief({ kind: 'bridge', span_m: 20 })).toThrow(/kind/);
    expect(() => parseBrief({ kind: 'truss', span_m: 500 })).toThrow(/span_m/);
  });

  it('inside the atlas, builds the lightest typologies the app has at their best depth, with the atlas profiles in the steel studied', () => {
    const k = knowledgeFor(truss, S275);
    expect(k.atlas.inDomain).toBe(true);
    expect(k.alternatives.length).toBeGreaterThanOrEqual(2);
    expect(k.alternatives.length).toBeLessThanOrEqual(3);
    const fromAtlas = k.alternatives.filter((a) => a.source === 'atlas');
    expect(fromAtlas.length).toBeGreaterThanOrEqual(1);
    for (const a of fromAtlas) {
      expect(a.spec.generator).toBe('truss');
      const p = a.spec.params as { kind: string; webPattern: string; depthM: number };
      expect(p.kind).toBe('pratt');
      expect(p.depthM).toBeCloseTo(12 / a.atlas!.spanOverDepth, 2);
      expect(a.spec.profiles.chord).toBe(a.atlas!.profiles.topChord);
      expect(a.spec.bottomChord).toBe(a.atlas!.profiles.bottomChord);
      expect(a.spec.profilesGiven).toEqual([]);
    }
  });

  it('counts and says of a shed the members its model has, with the braces and ties it is detailed with', () => {
    const { alternatives } = knowledgeFor(parseBrief({ kind: 'shed', span_m: 14, length_m: 36, spacing_m: 6 }));
    for (const a of alternatives) {
      modelStore.clear();
      placeGenerated(a.spec, 'x');
      expect(a.members).toBe(modelStore.elements.size);
      expect(a.summary).toMatch(new RegExp(`\\b${modelStore.elements.size}\\b`));
    }
  });

  it('beside the lightest, offers the truss at the depth the books use, and a portal for a short shed', () => {
    const k = knowledgeFor(truss);
    const usual = k.alternatives.at(-1)!;
    expect(usual.source).toBe('rules');
    expect(usual.label).toMatch(/L\/15, usual depth$/);
    expect((usual.spec.params as { depthM: number }).depthM).toBe(0.8);
    expect(usual.rules).toEqual(expect.arrayContaining(['steel.truss.flat.depth', 'steel.truss.cost.depth']));
    expect(usual.spec.tubeJoints).toBe('perimeter');
    const shed = knowledgeFor(parseBrief({ kind: 'shed', span_m: 14, length_m: 36, spacing_m: 6, live_load: 0.5, dead_load: 0.35 }));
    expect(shed.atlas.inDomain).toBe(true);
    expect(shed.alternatives[0]!.source).toBe('atlas');
    expect(shed.alternatives.find((a) => a.label === 'Solid-web portal with stays at the purlins')!.rules).toContain('steel.shed.portal.or.truss');
    const wide = knowledgeFor(parseBrief({ kind: 'shed', span_m: 24, length_m: 36, spacing_m: 6, live_load: 0.5, dead_load: 0.35 }));
    expect(wide.alternatives.map((a) => a.label), 'from 16 m the books weigh the portal against trusses').toContain('Solid-web portal with stays at the purlins');
    expect(knowledgeFor(parseBrief({ kind: 'shed', span_m: 36, length_m: 36, spacing_m: 6, live_load: 0.5, dead_load: 0.35 })).alternatives.map((a) => a.label)).not.toContain('Solid-web portal with stays at the purlins');
    expect(wide.warnings).not.toContain('steel.shed.joints');
    expect(knowledgeFor(parseBrief({ kind: 'shed', span_m: 24, length_m: 150, spacing_m: 6 })).warnings).toContain('steel.shed.joints');
  });

  it('names its options in the person\'s language', async () => {
    await ensureLocale('es');
    setLocale('es');
    try {
      const k = knowledgeFor(parseBrief({ kind: 'shed', span_m: 20, length_m: 30, site: { place: 'Rosario, Santa Fe', wind_speed_m_s: 50, seismic_zone: 1 } }));
      expect(k.alternatives.map((a) => a.label)).toEqual(['Pratt, trapecial', 'Pratt, plana L/15', 'Pórtico de alma llena', 'Pórtico de alma llena con tornapuntas en las correas']);
      expect(plainAlternative(parseBrief({ kind: 'truss', span_m: 12 })).label).toBe('Valores del generador');
    } finally {
      setLocale('en');
    }
  });

  it('outside it (a shed with wind and earthquake, or a span it does not cover), builds options from the rules and says why', () => {
    const shed = parseBrief({ kind: 'shed', span_m: 20, length_m: 30, site: { place: 'Rosario, Santa Fe', wind_speed_m_s: 50, seismic_zone: 1 } });
    const k = knowledgeFor(shed);
    expect(k.atlas.inDomain).toBe(false);
    expect(!k.atlas.inDomain && k.atlas.reasons).toEqual([{ key: 'knowledge.out.lateral' }]);
    expect(k.alternatives.map((a) => a.label)).toEqual(['Pratt, trapezoidal', 'Pratt, flat L/15', 'Solid-web portal', 'Solid-web portal with stays at the purlins']);
    expect(k.alternatives.every((a) => a.source === 'rules' && a.rules.length > 0)).toBe(true);
    expect(k.alternatives[0]!.spec.site?.place).toBe('Rosario, Santa Fe');
    expect((k.alternatives[0]!.spec.params as { bayM: number; frames: number }).bayM).toBe(5);
    const long = knowledgeFor(parseBrief({ kind: 'truss', span_m: 60 }));
    expect(long.atlas.inDomain).toBe(false);
    expect(long.alternatives.map((a) => a.label)).toEqual(['Pratt, trapezoidal', 'Pratt, flat L/15']);
  });

  it('optimizing tries the first option across its 5 % band, or a shed at other frame spacings', () => {
    const k = knowledgeFor(truss);
    const band = k.alternatives[0]!.atlas!.band;
    const opt = optimizeAlternatives(truss, k);
    expect(opt.map((a) => (a.spec.params as { depthM: number }).depthM)).toEqual([...new Set([band[0], k.alternatives[0]!.atlas!.spanOverDepth, band[1]])].map((r) => Math.round((12 / r) * 100) / 100));
    const shed = parseBrief({ kind: 'shed', span_m: 20, length_m: 30, site: { place: 'Rosario', wind_speed_m_s: 50, seismic_zone: 1 } });
    const spacings = optimizeAlternatives(shed, knowledgeFor(shed)).map((a) => (a.spec.params as { bayM: number }).bayM);
    expect(spacings.length).toBeGreaterThanOrEqual(2);
    expect(new Set(spacings).size).toBe(spacings.length);
    expect(opt[0]!.call.name).toBe('create_roof_truss');
    expect(opt[0]!.call.input.profiles).toBeTruthy();
  });

  it('with a known suction, reads its own scenario; bracing only at supports and a transport limit are warned of', () => {
    const k = knowledgeFor(parseBrief({ kind: 'truss', span_m: 24, spacing_m: 6, live_load: 1, dead_load: 0.35, wind_suction_kn_m2: 1.2, bottom_chord_bracing: 'supports', max_depth_m: 1.5 }));
    expect(k.atlas.inDomain).toBe(true);
    expect(k.warnings).toEqual(['steel.truss.bottom.bracing', 'steel.truss.suction.typology', 'steel.truss.transport.depth']);
    for (const a of k.alternatives) expect((a.spec.params as { depthM: number }).depthM).toBeLessThanOrEqual(1.5);
    const rules = knowledgeFor(parseBrief({ kind: 'truss', span_m: 24, wind_suction_kn_m2: 1.2, spacing_m: 7 }));
    expect(rules.atlas.inDomain).toBe(false);
    expect(rules.warnings).toContain('steel.truss.suction.typology');
    expect(rules.alternatives[0]!.label).toMatch(/^Warren with posts/);
    expect((rules.alternatives[0]!.spec.params as { webPattern: string }).webPattern).toBe('warrenPosts');
  });

  it('builds the generator\'s own defaults for "generate without studied configurations"', () => {
    const p = plainAlternative(truss);
    expect(p.source).toBe('plain');
    expect(p.spec.profiles.chord).toBe('IPE 100');
  });

  it('ranks the options by the objective, one the steel sheet did not verify whole last whatever it weighs', () => {
    const snap = (sections: string[], nodes: number) => ({ nodes: Array.from({ length: nodes }, (_, i) => [i + 1, { id: i + 1, x: i, y: 0 }]), sections: sections.map((n, i) => [i + 1, { id: i + 1, name: n, a: 1, iz: 1 }]), elements: sections.map((_, i) => [i + 1, { id: i + 1, nodeI: 1, nodeJ: 2, sectionId: i + 1 }]) }) as never;
    const r = (kg: number, sections: string[], nodes: number, n: number, ok = true): OptionResult => ({ label: '', summary: '', kg, perM2: kg / 72, code: 'cirsoc301-2018', worst: ok ? 0.9 : null, deflection: { n, limit: 300 }, converged: ok, unresolved: [], pending: 0, snapshot: snap(sections, nodes) });
    const results = [r(400, ['A', 'B', 'C'], 20, 400), r(300, ['A', 'B', 'C', 'D'], 30, 320), r(200, ['A'], 10, 500, false)];
    expect(rankResults(results, 'weight').map((x) => x.index)).toEqual([1, 0, 2]);
    expect(rankResults(results, 'profiles').map((x) => x.index)).toEqual([0, 1, 2]);
    expect(rankResults(results, 'joints').map((x) => x.index)).toEqual([0, 1, 2]);
    expect(rankResults(results, 'deflection').map((x) => x.index)).toEqual([0, 1, 2]);
    const k = knowledgeFor(truss);
    const digest = rankedDigest(k.alternatives.concat(k.alternatives).slice(0, 3), results, rankResults(results, 'weight'), 'weight');
    expect(digest.split('\n')[0]).toBe('Options built, sized and checked with the steel sheet (CIRSOC 301-2018), and ranked by weight:');
    expect(digest).toMatch(/3\. .*not verified by the steel sheet/);
    expect(digest.split('\n')[3]).not.toContain('worst ratio');
    const held = [results[0]!, { ...results[1]!, converged: false, worst: null, pending: 4 }];
    expect(rankResults(held, 'weight').map((x) => x.index)).toEqual([0, 1]);
    expect(rankedDigest(k.alternatives.slice(0, 2), held, rankResults(held, 'weight'), 'weight')).toMatch(/2\. .*4 steel members the sheet could not verify/);
    const unsized = results.map((x) => ({ ...x, code: null, converged: false, worst: null, unsized: 'nothingChecked' as const }));
    const none = rankedDigest(k.alternatives.concat(k.alternatives).slice(0, 3), unsized, rankResults(unsized, 'weight'), 'weight');
    expect(none.split('\n')[0]).toContain('not sized');
    expect(none).not.toMatch(/worst ratio/);
    expect(estimateSeconds(k.alternatives)).toBeGreaterThan(0);
    const noArea = results.map((x) => ({ ...x, perM2: null }));
    expect(rankedDigest(k.alternatives.slice(0, 1), noArea.slice(0, 1), rankResults(noArea.slice(0, 1), 'weight'), 'weight', 72)).toContain('5.6 kg/m²');
    expect(rankedDigest(k.alternatives.slice(0, 1), noArea.slice(0, 1), rankResults(noArea.slice(0, 1), 'weight'), 'weight')).not.toContain('kg/m²');
  });
});

describe('the options built and sized by the app, with no LLM', () => {
  it('the Pratt of 12 m from the atlas row r1, with its post, S275 and the tube joints declared: the steel sheet verifies every member at the atlas profiles, in second order, and the two halves of each chord alike', async () => {
    uiStore.analysisMode = 'pro';
    modelStore.clear(); historyStore.clear();
    const pratt = knowledgeFor(truss, S275).alternatives.find((a) => a.atlas?.typology === 'pratt')!;
    expect(pratt.atlas).toMatchObject({ spanM: 12, liveKnM2: 0.5, spanOverDepth: 7, panels: 4, profiles: { topChord: 'CF SHS 70x70x3', web: 'CF SHS 40x40x2', post: 'CF SHS 50x50x2.5' } });
    expect(pratt.spec).toMatchObject({ gradeId: 'en-s275', tubeJoints: 'perimeter', profiles: { chord: 'CF SHS 70x70x3', diagonal: 'CF SHS 40x40x2', post: 'CF SHS 50x50x2.5' } });
    placeGenerated(pratt.spec, 'x');
    expect([...modelStore.elements.values()].every((e) => (e as { tensionConnection?: { i?: { weld?: string } } }).tensionConnection?.i?.weld === 'perimeter')).toBe(true);
    await runGlobalSolve();
    const sheet = buildSheet(steelSheetCode());
    expect(modelStore.analysis?.perCombination).toBe('pdelta');
    expect(sheet.counts.incomplete).toBe(0);
    expect(sheet.counts).toMatchObject({ fail: 0, ok: modelStore.elements.size });
    const level = (id: number) => modelStore.nodes.get(id)!, chords = { bottom: [] as Array<{ x: number; ratio: number }>, top: [] as Array<{ x: number; ratio: number }> };
    for (const m of sheet.groups.flatMap((g) => g.members)) {
      const e = modelStore.elements.get(m.elementId)!, [a, b] = [level(e.nodeI), level(e.nodeJ)];
      if (Math.abs((a.z ?? 0) - (b.z ?? 0)) > 1e-6) continue;
      chords[Math.abs(a.z ?? 0) < 1e-6 ? 'bottom' : 'top'].push({ x: (a.x + b.x) / 2, ratio: m.ratio! });
    }
    for (const [chord, inner, outer] of [['bottom', 0.926, 0.651], ['top', 0.961, 0.721]] as const) {
      const ratios = chords[chord].sort((a, b) => a.x - b.x).map((p) => p.ratio);
      expect(ratios).toHaveLength(4);
      expect(ratios[3]).toBeCloseTo(ratios[0]!, 6);
      expect(ratios[2]).toBeCloseTo(ratios[1]!, 6);
      expect(ratios[1]).toBeCloseTo(inner, 2);
      expect(ratios[0]).toBeCloseTo(outer, 2);
    }
  }, 240_000);

  it('a 12 m truss: each option is placed, sized by the steel sheet and weighed, the model on the canvas comes back, and the lightest the sheet verified whole is recommended, under each objective without computing again', async () => {
    uiStore.analysisMode = 'pro';
    modelStore.clear(); historyStore.clear();
    const k = knowledgeFor(truss);
    const results = await runComparison(asCompareSpec(k.alternatives), () => {});
    expect(results).toHaveLength(k.alternatives.length);
    const ranked = rankResults(results, 'weight');
    const pratt = k.alternatives.findIndex((a) => a.atlas?.typology === 'pratt');
    expect(results[pratt]!.code).toBe('cirsoc301-2018');
    expect(results[pratt]!.unresolved).toEqual([]);
    expect(results.every((r) => r.converged && r.pending === 0 && r.worst! <= 1)).toBe(true);
    expect(ranked.every((r) => r.sound)).toBe(true);
    expect(results[ranked[0]!.index]!.kg).toBe(Math.min(...results.map((r) => r.kg)));
    expect(rankedDigest(k.alternatives, results, ranked, 'weight')).toMatch(/1\. .*worst ratio 0\.\d+/);
    const rows = results.map(({ snapshot: _, ...row }) => row);
    for (const o of OBJECTIVES) expect(rankRows(rows, o), o).toEqual(rankResults(results, o));
    expect(rankRows(rows, 'weight', ['suction']).some((r) => r.sound)).toBe(false);
    expect(rankedDigest(k.alternatives, results, ranked, 'weight')).toContain('Hypothesis: tube members welded all around the perimeter at their ends, U = 1');
    expect(modelStore.elements.size).toBe(0);
  }, 240_000);
});
