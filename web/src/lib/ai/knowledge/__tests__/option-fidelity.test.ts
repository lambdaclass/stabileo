import { beforeAll, describe, expect, it } from 'vitest';
import '../../../store/index';
import { ensureLocale, setLocale, t } from '../../../i18n';
import { findProfile } from '../../../engine/generators/profile-resolve';
import { buildGenerated, parseTruss, topologyOf } from '../../capabilities/parametric';
import type { ShedParams } from '../../../engine/generators/shed';
import type { TrussParams } from '../../../engine/generators/truss-topology';
import { generatedAssumptions } from '../../assumptions';
import { parseBrief, type KnowledgeBrief } from '../brief';
import { knowledgeFor, optimizeAlternatives, rankResults, type Alternative } from '../alternatives';
import { APP_SHAPE, atlasTable, queryAtlas, queryTruss, type AtlasRow, type AtlasTypology } from '../atlas';
import { optionToUse, startingKgM2 } from '../option-facts';
import { buildsLines, referenceLine, unmodelledLines } from '../card-text';
import { webName } from '../shapes';
import type { DesignBasis } from '../predimension';

beforeAll(async () => { await ensureLocale('en'); setLocale('en'); });

const S275: DesignBasis = { loadCode: 'cirsoc-101-2025', steelCode: 'cirsoc-301-2018', steelFyMPa: 275, steelGradeId: 'en-s275' };
const F24: DesignBasis = { ...S275, steelFyMPa: 240, steelGradeId: 'iram-f24' };
const truss = (more: Record<string, unknown> = {}) => parseBrief({ kind: 'truss', span_m: 24, spacing_m: 6, live_load: 1, dead_load: 0.35, deflection: 300, ...more });
const used = (k: ReturnType<typeof knowledgeFor>, b: KnowledgeBrief): Alternative => k.alternatives[optionToUse(k.alternatives, b.objective).index]!;

/** The study's weights carry two decimals and the catalogue's density: about 2 % on the lightest truss. */
const TOLERANCE = 0.025;

/** The steel of a flat truss from its definition: chords the whole span, `n` panels of depth `h`, the web each typology has. */
function kgByDefinition(r: AtlasRow): number | null {
  const kg = (name: string | null) => findProfile(name!)!.weight;
  const n = r.panels, p = r.spanM / n, h = r.depthM, whole = Math.hypot(p, h), half = Math.hypot(p / 2, h);
  const chords = r.spanM * (kg(r.profiles.topChord) + kg(r.profiles.bottomChord));
  const web = r.profiles.web, post = r.profiles.post;
  const total: Partial<Record<AtlasTypology, () => number>> = {
    pratt: () => chords + n * whole * kg(web) + (n + 1) * h * kg(post),
    howe: () => chords + n * whole * kg(web) + (n + 1) * h * kg(post),
    warren_v: () => chords + n * whole * kg(web) + (n + 1) * h * kg(post),
    warren: () => chords - p * kg(r.profiles.topChord) + 2 * n * half * kg(web),
  };
  return total[r.typology] ? total[r.typology]!() / (r.spanM * r.scenario.spacingM) : null;
}

describe('a studied typology and the geometry the app builds', () => {
  const base = atlasTable().scenarios.findIndex((s) => s.spacingM === 6 && s.deflection === 300 && !s.suctionKnM2 && !s.slopeDeg && s.chords === 'cf_shs' && s.fyMPa === 275 && s.code === 'cirsoc301' && s.supports === 'bottomPinRoller' && s.deflectionBase === 'D+L');
  const rows = atlasTable().rows.filter((r) => r[0] === base).flatMap((r) => {
    const a = queryAtlas({ typology: atlasTable().typologies[r[1]] as AtlasTypology, spanM: r[2], liveKnM2: r[3] });
    return a.inDomain ? a.rows.filter((x) => !x.interpolated) : [];
  });
  const built = (r: AtlasRow, web: string) => startingKgM2(parseTruss(
    { span_m: r.spanM, spacing_m: r.scenario.spacingM, kind: 'pratt', web, depth_m: r.depthM, panels_per_half: r.panels / 2, steel_grade: 'S275' },
    { starting: { chord: r.profiles.topChord, diagonal: r.profiles.web, post: r.profiles.post ?? r.profiles.web }, bottomChord: r.profiles.bottomChord },
  ).spec)!;

  it('weighs, from its definition, what the study says it weighs', () => {
    const checked = rows.filter((r) => kgByDefinition(r) !== null);
    expect(checked.length).toBeGreaterThan(80);
    for (const r of checked) expect(Math.abs(kgByDefinition(r)! / r.kgM2 - 1), `${r.typology} ${r.spanM} m ${r.liveKnM2}`).toBeLessThan(TOLERANCE);
  });

  it('is built only where the model weighs the same: Pratt, Howe and Warren with posts', () => {
    const mapped = rows.filter((r) => APP_SHAPE[r.typology]);
    expect(new Set(mapped.map((r) => r.typology))).toEqual(new Set(['pratt', 'howe', 'warren_v']));
    for (const r of mapped) expect(Math.abs(built(r, APP_SHAPE[r.typology]!.web) / r.kgM2 - 1), `${r.typology} ${r.spanM} m ${r.liveKnM2}`).toBeLessThan(TOLERANCE);
  });

  it('is read only where the generator\'s pattern of its name is another truss: Warren with half the diagonals, and K opening the other way', () => {
    expect([APP_SHAPE.warren, APP_SHAPE.k]).toEqual([null, null]);
    const app = (r: AtlasRow, web: string) => parseTruss({ span_m: r.spanM, kind: 'pratt', web, depth_m: r.depthM, panels_per_half: r.panels / 2 }).topology;
    const warren = rows.filter((r) => r.typology === 'warren'), k = rows.filter((r) => r.typology === 'k');
    expect(Math.min(warren.length, k.length)).toBeGreaterThan(10);
    for (const r of warren) expect(app(r, 'warren').counts.diagonal, 'the study\'s has two a panel').toBe(r.panels);
    for (const r of k) {
      const { nodes, members } = app(r, 'k');
      const halves = members.filter((m) => m.role === 'diagonal').map((m) => [nodes[m.a]!, nodes[m.b]!] as const).filter(([p, q]) => p.x < r.spanM / 2 + 1e-6 && q.x < r.spanM / 2 + 1e-6 && Math.abs(p.z - r.depthM / 2) < 1e-6);
      expect(halves.length).toBeGreaterThan(0);
      for (const [mid, chord] of halves) expect(mid.x, 'the study\'s leaves the mid-post node nearer the bearing').toBeGreaterThan(chord.x);
    }
  });
});

describe('what the first button promises and what it builds', () => {
  it.each([36, 42, 48])('at %i m the Warren with posts studied as the lightest is the one the button says and builds', (span_m) => {
    const b = truss({ span_m, live_load: 2 }), k = knowledgeFor(b, S275);
    expect(referenceLine(k)).toMatchObject({ readOnly: false });
    expect(referenceLine(k)!.text).toContain('Warren with posts');
    const a = used(k, b), p = a.spec.params as TrussParams;
    expect(p.webPattern).toBe('warrenPosts');
    expect(buildsLines(b, k)[0]).toContain(`${a.label}, ${p.depthM.toLocaleString('en', { maximumFractionDigits: 2 })} m deep, ${p.panelsPerHalf * 2} panels, S275`);
    expect(Math.abs(a.startingKgM2! / a.atlas!.kgM2 - 1)).toBeLessThan(TOLERANCE);
  });

  it('where a Warren without posts is the lightest studied, it stays a reference and the button says and builds another', () => {
    const b = truss({ span_m: 18, live_load: 1, bottom_chord_bracing: 'every2' }), k = knowledgeFor(b, S275);
    expect(k.atlas.inDomain && k.atlas.rows[0]!.typology).toBe('warren');
    expect(referenceLine(k)).toMatchObject({ readOnly: true });
    const a = used(k, b);
    expect((a.spec.params as TrussParams).webPattern).toBe('pratt');
    expect(buildsLines(b, k)[0]).toContain(a.label);
    expect(a.startingKgM2!).toBeGreaterThan(k.atlas.inDomain ? k.atlas.rows[0]!.kgM2 : Infinity);
  });

  it('where the lightest studied typology is one it builds, reference and button agree', () => {
    const b = truss(), k = knowledgeFor(b, S275), a = used(k, b);
    expect(referenceLine(k)).toMatchObject({ readOnly: false });
    expect(k.atlas.inDomain && k.atlas.rows[0]).toBe(a.atlas);
    expect(a.startingKgM2! / a.atlas!.kgM2).toBeCloseTo(1, 1);
    expect(a.adapted).toEqual([]);
  });

  it('two typologies of the same weight: the one offered first is the one described and built', () => {
    const b = truss(), k = knowledgeFor(b, S275);
    const tied = { ...k, alternatives: k.alternatives.map((a) => ({ ...a, startingKgM2: 10 })) };
    expect(optionToUse(tied.alternatives, 'weight')).toEqual({ index: 0, settled: true });
    expect(buildsLines(b, tied)[0]).toContain(tied.alternatives[0]!.label);
  });

  it('over the whole study, every option has the web, depth, panels and steel it is described by', () => {
    for (const live_load of [0.5, 1, 2]) for (const span_m of [12, 15, 18, 21, 24, 27, 30, 36, 42, 48]) {
      const b = truss({ span_m, live_load }), k = knowledgeFor(b, F24);
      const a = used(k, b), p = a.spec.params as TrussParams;
      expect(a.label.startsWith(`${webName(p.webPattern as 'pratt')} L/`)).toBe(true);
      expect(buildsLines(b, k)[0]).toContain(`${p.panelsPerHalf * 2} panels`);
      const posts = topologyOf(a.spec).members.filter((m) => m.role === 'post').length;
      expect(posts).toBe(p.panelsPerHalf * 2 + 1);
    }
  });
});

describe('the two chords', () => {
  const chordsOf = (a: Alternative) => {
    const t = topologyOf(a.spec), { json } = buildGenerated(a.spec, t, 'x');
    const at = new Map(json.nodes.map((n) => [n.id, n])), name = new Map(json.sections.map((s) => [s.id, String(s.name)]));
    const of = (top: boolean) => new Set(json.elements.filter((e, k) => t.members[k]?.role === 'chord' && (at.get(e.nodeI)!.z > 0.01) === top).map((e) => name.get(e.sectionId)!));
    return { top: [...of(true)], bottom: [...of(false)] };
  };

  it('each starts at its own studied profile, the bottom one the heavier where uplift compresses it', () => {
    const gravity = knowledgeFor(truss({ live_load: 2, span_m: 30 }), S275).alternatives[0]!;
    expect(chordsOf(gravity)).toEqual({ top: [gravity.atlas!.profiles.topChord], bottom: [gravity.atlas!.profiles.bottomChord] });
    const uplift = knowledgeFor(truss({ wind_suction_kn_m2: 1.2, bottom_chord_bracing: 'supports' }), S275).alternatives[0]!;
    const { top, bottom } = chordsOf(uplift);
    expect(findProfile(bottom[0]!)!.weight).toBeGreaterThan(findProfile(top[0]!)!.weight);
  });

  it('comes back from the call the assistant corrects it from', () => {
    const a = knowledgeFor(truss({ live_load: 2, span_m: 30 }), S275).alternatives[0]!;
    expect((a.call.input.profiles as Record<string, string>).bottom_chord).toBe(a.spec.bottomChord);
    expect(parseTruss(a.call.input).spec.bottomChord).toBe(a.spec.bottomChord);
  });
});

describe('the terms of the study and the project\'s', () => {
  it('builds every option of a comparison in the project\'s steel, larger at the start where it is weaker than the study\'s', () => {
    const k = knowledgeFor(truss({ span_m: 30, live_load: 2 }), F24);
    expect(new Set(k.alternatives.map((a) => a.spec.gradeId))).toEqual(new Set(['iram-f24']));
    const a = k.alternatives[0]!;
    expect(a.adapted).toContain('steel');
    for (const [own, studied] of [[a.spec.profiles.chord, a.atlas!.profiles.topChord], [a.spec.bottomChord, a.atlas!.profiles.bottomChord]] as const) expect(findProfile(own!)!.a).toBeGreaterThanOrEqual(findProfile(studied)!.a * (275 / 240) - 1e-6);
    expect(buildsLines(truss({ span_m: 30, live_load: 2 }), k).join(' ')).toContain('the study is of S275');
  });

  it('a depth that can travel takes chords for the force it brings, and does not claim the study\'s weight', () => {
    const b = truss({ span_m: 36, live_load: 2, max_depth_m: 3 }), a = knowledgeFor(b, S275).alternatives[0]!;
    expect((a.spec.params as TrussParams).depthM).toBe(3);
    expect(a.adapted).toContain('depth');
    const force = (36 / a.atlas!.spanOverDepth) / 3;
    expect(force).toBeGreaterThan(1.2);
    expect(findProfile(a.spec.profiles.chord!)!.a).toBeGreaterThanOrEqual(findProfile(a.atlas!.profiles.topChord)!.a * force - 1e-6);
    for (const o of optimizeAlternatives(b, knowledgeFor(b, S275))) expect((o.spec.params as TrussParams).depthM).toBeLessThanOrEqual(3 + 1e-9);
  });

  it('says a case read between two computed ones is not one of them', () => {
    const b = truss({ span_m: 25, live_load: 1 }), k = knowledgeFor(b, S275);
    expect(k.alternatives[0]!.adapted).toContain('interpolated');
    expect(buildsLines(b, k).join(' ')).toContain('confirmed by solving');
  });

  it('a shed is looked up at the bay it is built with, not at the spacing asked for', () => {
    const b = parseBrief({ kind: 'shed', span_m: 24, length_m: 27, clear_height_m: 6, spacing_m: 6, live_load: 1, dead_load: 0.35 });
    const k = knowledgeFor(b, S275), p = k.alternatives[0]!.spec.params as ShedParams;
    expect(p.bayM * (p.frames - 1)).toBeCloseTo(27, 2);
    expect(p.bayM).not.toBeCloseTo(6, 2);
    expect(k.atlas.inDomain && k.atlas.rows[0]!.equivalent).toBe(true);
    expect(k.alternatives[0]!.adapted).toContain('interpolated');
  });
});

describe('the study read under the same line loads', () => {
  it('gives the weight computed at the other spacings, less what those cases missed by trying six depths where the base tried fourteen', () => {
    const ratios: number[] = [];
    for (const typology of ['pratt', 'howe', 'warren', 'warren_v'] as const) for (const spacingM of [4, 8, 10]) for (const spanM of [12, 15, 18, 24, 30, 36]) {
      const computed = queryAtlas({ typology, spanM, liveKnM2: 1, spacingM });
      if (!computed.inDomain) continue;
      const t = atlasTable(), without = { ...t, scenarios: t.scenarios.map((s) => (s.spacingM === spacingM ? { ...s, spacingM: 99 } : s)) };
      const read = queryTruss({ typology, spanM, liveKnM2: 1, spacingM }, without);
      if (read.inDomain) ratios.push(read.rows[0]!.kgM2 / computed.rows[0]!.kgM2);
    }
    expect(ratios.length).toBeGreaterThan(30);
    expect(Math.min(...ratios)).toBeGreaterThan(0.9);
    expect(Math.max(...ratios)).toBeLessThan(1.1);
    expect(ratios.sort((a, b) => a - b)[ratios.length >> 1]!).toBeGreaterThan(0.95);
  });

  it('a heavier dead load weighs more and a lighter one less, both read and neither at the computed one\'s weight', () => {
    const kg = (deadKnM2: number) => { const a = queryTruss({ typology: 'pratt', spanM: 24, liveKnM2: 1, deadKnM2 }); return a.inDomain ? a.rows[0]!.kgM2 : NaN; };
    expect(kg(0.25)).toBeLessThan(kg(0.35));
    expect(kg(0.45)).toBeGreaterThan(kg(0.35));
  });

  it('is never read across a suction, where a lighter roof is the worse one', () => {
    const a = queryTruss({ spanM: 24, liveKnM2: 1, suctionKnM2: 1.2, deadKnM2: 0.25 });
    expect(!a.inDomain && a.reasons.map((r) => r.key)).toEqual(['knowledge.out.dead']);
  });
});

describe('what the brief asks and the models do not carry', () => {
  it('is said for a shed given a suction and no place, and no option stands as verified for it', () => {
    const b = parseBrief({ kind: 'shed', span_m: 24, length_m: 36, spacing_m: 6, live_load: 1, dead_load: 0.35, wind_suction_kn_m2: 1.2, bottom_chord_bracing: 'supports' }), k = knowledgeFor(b, S275);
    expect(k.unmodelled).toEqual(['suction', 'bottomBracing']);
    expect(unmodelledLines(b, k)[0]).toContain('1.2 kN/m²');
    const ok = { label: '', summary: '', kg: 1, perM2: 1, code: 'cirsoc301-2018', worst: 0.9, deflection: { n: 400, limit: 300 }, converged: true, unresolved: [], pending: 0, snapshot: { nodes: [], elements: [], sections: [] } } as never;
    expect(rankResults([ok], 'weight')[0]!.sound).toBe(true);
    expect(rankResults([ok], 'weight', k.unmodelled)[0]!.sound).toBe(false);
    expect(knowledgeFor(truss({ wind_suction_kn_m2: 1.2, bottom_chord_bracing: 'supports' }), S275).unmodelled, 'a lone truss carries both').toBeUndefined();
  });

  it('is said for a lone truss given a suction outside PRO, where its model has none', () => {
    const b = truss({ wind_suction_kn_m2: 1.2 });
    expect(knowledgeFor(b, S275, false).unmodelled).toEqual(['suction']);
    expect(knowledgeFor(truss(), S275, false).unmodelled).toBeUndefined();
    const wind = (pro: boolean) => generatedAssumptions(knowledgeFor(b, S275, pro).alternatives[0]!.spec, '', '', pro).find((a) => a.key === 'wind')!.value;
    expect(wind(true)).toContain('1.2 kN/m²');
    expect(wind(false)).toBe(t('ai.as.windValue'));
  });
});

describe('the objective and the first button', () => {
  const web = (a: Alternative) => { const p = a.spec.params as TrussParams & Partial<ShedParams>, truss = (p.truss ?? p) as TrussParams; return [truss.kind, truss.webPattern]; };

  it('"optimize" works on the option the first button builds, by weight and by joints', () => {
    const heavy = parseBrief({ kind: 'shed', span_m: 45, length_m: 90 }), few = parseBrief({ kind: 'shed', span_m: 20, length_m: 30, clear_height_m: 6, spacing_m: 6, live_load: 1, dead_load: 0.35, objective: 'joints' });
    for (const b of [heavy, few]) {
      const k = knowledgeFor(b, S275);
      expect(optionToUse(k.alternatives, b.objective).index, b.objective).toBeGreaterThan(0);
      for (const o of optimizeAlternatives(b, k)) expect(web(o), b.objective).toEqual(web(used(k, b)));
    }
  });

  it('outside the study, the option built meanwhile is the lightest at its starting profiles, as the card says', () => {
    const b = parseBrief({ kind: 'shed', span_m: 20, length_m: 30, site: { place: 'Rosario', wind_speed_m_s: 50, seismic_zone: 1 } }), k = knowledgeFor(b, S275);
    expect(k.alternatives.every((a) => a.source === 'rules')).toBe(true);
    expect(used(k, b).startingKgM2).toBe(Math.min(...k.alternatives.map((a) => a.startingKgM2!)));
    expect(optionToUse(k.alternatives, 'weight').settled).toBe(false);
  });

  it('the profiles assumed of a draft name the bottom chord\'s own', () => {
    const b = truss({ span_m: 36, live_load: 2 }), { spec } = used(knowledgeFor(b, S275), b);
    expect(Object.values(spec.profiles)).not.toContain(spec.bottomChord);
    expect(generatedAssumptions(spec, '', '').find((a) => a.key === 'profiles')!.value.split(', ')).toContain(spec.bottomChord);
  });

  it('joints are counted on the geometry; profiles and deflection wait for the comparison, and the card says so', () => {
    const options = knowledgeFor(truss({ span_m: 36, live_load: 1 }), S275).alternatives;
    const joints = options.map((a) => topologyOf(a.spec).nodes.length);
    expect(joints[optionToUse(options, 'joints').index]).toBe(Math.min(...joints));
    for (const objective of ['profiles', 'deflection'] as const) {
      expect(optionToUse(options, objective).settled).toBe(false);
      const b = truss({ span_m: 36, objective });
      expect(buildsLines(b, knowledgeFor(b, S275)).join(' ')).toContain('settled by comparing');
    }
  });

  it('an option over the deflection asked for, or whose deflection could not be read, does not win', () => {
    const r = (kg: number, more: Record<string, unknown>) => ({ label: '', summary: '', kg, perM2: 1, code: 'cirsoc301-2018', worst: 0.9, deflection: { n: 400, limit: 300 }, converged: true, unresolved: [], pending: 0, snapshot: { nodes: [], elements: [], sections: [] }, ...more }) as never;
    const rows = [r(100, { deflection: { n: 250, limit: 300 } }), r(110, { deflection: null, deflectionUnread: true }), r(200, {})];
    expect(rankResults(rows, 'weight').map((x) => [x.index, x.sound])).toEqual([[2, true], [0, false], [1, false]]);
    expect(rankResults(rows.slice(0, 2), 'deflection').some((x) => x.sound)).toBe(false);
  });
});

describe('the solid-web portal', () => {
  it('stands on solid columns of the profile its rule sized, with no lattice anywhere', () => {
    for (const site of [undefined, { place: 'Rosario', wind_speed_m_s: 50, seismic_zone: 1 }]) {
      const k = knowledgeFor(parseBrief({ kind: 'shed', span_m: 20, length_m: 30, clear_height_m: 6, spacing_m: 6, live_load: 1, dead_load: 0.35, ...(site ? { site } : {}) }), S275);
      const portal = k.alternatives.find((a) => a.label === 'Solid-web portal with stays at the purlins')!;
      const { counts } = topologyOf(portal.spec);
      expect(counts).toMatchObject({ chord: 0, post: 0, diagonal: 0 });
      expect(counts.column).toBeGreaterThan(0);
      const column = findProfile(portal.spec.profiles.column!)!, rafter = findProfile(portal.spec.profiles.rafter!)!;
      expect(column.iy).toBeGreaterThanOrEqual(rafter.iy);
    }
  });
});
