import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { parseShed, buildGenerated, generatedName } from '../capabilities/parametric';
import { placeGenerated } from '../generated-place';
import { shedLoadPlan, symmetric } from '../shed-loads';
import { parseSite, siteCodesOf, siteInput, siteSchema } from '../site';
import { loadCodesAt } from '../site/project-codes';
import { defaultRegulations } from '../../codes/roles';
import { generatedAssumptions, generatedWithEdits } from '../assumptions';
import { setLocale } from '../../i18n';
import { withHandEdits } from '../conversation';
import { TIE_PROFILE, TIE_SPACING_M } from '../capabilities/chord-ties';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { regulationsStore } from '../../store/regulations.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { runGlobalSolve } from '../../engine/live-calc';
import { analysisCost } from '../../engine/analysis-cost';
import { deflectionChecks } from '../../store/serviceability';
import { seniorReview, seniorReviewWithSheet, upliftTrace } from '../../review/senior-review';
import { resultsStore } from '../../store/results.svelte';
import { aiProvenance } from '../ai-provenance';
import { toolDefinitions } from '../capabilities/registry';
import { buildPromptParts } from '../capabilities/build-model';
import { candidateSection, catalogueProfileOf, membersFor } from '../../store/steel-optimise.svelte';
import { verdictFor } from '../../engine/steel/profile-optimise';
import { checkSteelMember } from '../../engine/verification-service';
import { G_RIGID, internalPressureCoefficient, velocityPressure } from '../../codes/cirsoc102/wind';
import { ALL_PROFILES, profileToSectionFull } from '../../data/steel-profiles';

const SHED = { span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 }, interpretation: 'x' };
const NEUQUEN = { place: 'Neuquén, Neuquén', wind_speed_m_s: 58.8, exposure: 'C', seismic_zone: 2, soil: 'SD' };

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); });

function place(input: Record<string, unknown>) {
  const { spec } = parseShed(input);
  placeGenerated(spec, '2026-12-08T10:00:00Z');
  return spec;
}

const Z = (n: { z?: number }) => n.z ?? 0;
const casesOf = (type: string) => modelStore.model.loadCases.filter((c) => c.type === type);

/** The resultant of a case, kN: nodal forces and line loads over their stretch. */
function resultant(caseId: number): { x: number; y: number; z: number } {
  const out = { x: 0, y: 0, z: 0 };
  for (const l of modelStore.loads) {
    const d = l.data as unknown as Record<string, number | undefined>;
    if (d.caseId !== caseId) continue;
    if (l.type === 'nodal3d') { out.x += d.fx ?? 0; out.y += d.fy ?? 0; out.z += d.fz ?? 0; continue; }
    const e = modelStore.elements.get(d.elementId!)!;
    const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
    const L = Math.hypot(b.x - a.x, b.y - a.y, Z(b) - Z(a));
    const len = (d.b ?? L) - (d.a ?? 0);
    const avg = (i?: number, j?: number) => (((i ?? 0) + (j ?? i ?? 0)) / 2) * len;
    out.x += avg(d.qXI, d.qXJ); out.y += avg(d.qYI, d.qYJ); out.z += avg(d.qZI, d.qZJ);
  }
  return out;
}

function box() {
  const ns = [...modelStore.nodes.values()];
  const xs = ns.map((n) => n.x), ys = ns.map((n) => n.y), zs = ns.map(Z);
  return { span: Math.max(...xs) - Math.min(...xs), length: Math.max(...ys) - Math.min(...ys), top: Math.max(...zs) };
}

describe('a shed loaded where it stands', () => {
  it('carries the roof loads, the wind of CIRSOC 102 and the earthquake of INPRES-CIRSOC 103, with the basis code combining them', () => {
    place({ ...SHED, site: NEUQUEN });
    expect(casesOf('D')).toHaveLength(1);
    expect(casesOf('Lr')).toHaveLength(1);
    expect(casesOf('L')).toHaveLength(0);
    expect(casesOf('W').length).toBeGreaterThanOrEqual(4);
    expect(casesOf('E').map((c) => c.name)).toHaveLength(2);
    expect(modelStore.analysis?.selfWeight?.[0]?.caseId).toBe(casesOf('D')[0]!.id);
    // Wind holding the shed down: 0,9 D + 1,0 W is among the combinations, for the uplift.
    const d = casesOf('D')[0]!.id, w = new Set(casesOf('W').map((c) => c.id));
    expect(modelStore.combinations.some((c) => c.factors.some((f) => f.caseId === d && f.factor === 0.9) && c.factors.some((f) => w.has(f.caseId) && f.factor === 1))).toBe(true);
    expect(modelStore.loads.every((l) => (l.data as { generatedBy?: string }).generatedBy === 'cirsoc101-2025-basis')).toBe(true);
    // Drawn, the gravity cases: every wind and earthquake case together would crowd every member.
    expect(uiStore.visibleLoadCases3D).toEqual(modelStore.model.loadCases.filter((c) => c.type === 'D' || c.type === 'Lr').map((c) => c.id));
  });

  it('presses the roof with the code\'s pressure: with the internal suction the whole roof is at C_p −0,18', () => {
    // A roof under 10° (0,9 m over 6 m): the coefficients by distance from the windward edge.
    place({ ...SHED, truss: { ...SHED.truss, rise_m: 0.9 }, site: NEUQUEN });
    const { span, length } = box();
    const edgeZ = 6 + 0.6;
    const p = { basicSpeed: 58.8, exposure: 'C' as const, siteAltitudeM: 0, kzt: 1, kztSurveyed: false, structureKind: 'building' as const, enclosure: 'enclosed' as const, meanRoofHeight: edgeZ, L: span, B: length, roofSlopeDeg: 0, rigid: true };
    const qh = velocityPressure(edgeZ, p) / 1000;
    const net = qh * G_RIGID * -0.18 + internalPressureCoefficient('enclosed') * qh;
    const c = casesOf('W').find((x) => x.name.includes('+X') && x.name.includes('−'))!;
    // Normal to each slope over its area is, vertically, the plan area.
    expect(resultant(c.id).z).toBeCloseTo(-net * span * length, 1);
  });

  it('sets the earthquake as C times the weight above the base, and records the site on the project\'s roles', () => {
    place({ ...SHED, site: NEUQUEN });
    const basis = modelStore.model.designData?.loadBasis as { factors?: { baseShear?: { value: number }; seismicWeight?: { value: number } } } | undefined;
    const v0 = basis?.factors?.baseShear?.value ?? 0;
    expect(v0).toBeGreaterThan(0);
    const ex = casesOf('E').find((c) => c.name.includes('X'))!;
    expect(resultant(ex.id).x).toBeCloseTo(v0, 3);
    expect(regulationsStore.binding('seismic').adapterId).toBe('inpres103-2018');
    expect(regulationsStore.binding('seismic').settings).toMatchObject({ zone: 2, site: 'SD', destinationGroup: 'B' });
    expect(regulationsStore.binding('wind').settings).toMatchObject({ basicSpeed: 58.8, exposure: 'C', enclosure: 'enclosed' });
  });

  it('in zone 0 makes no earthquake, and where the computed wind is lighter than §2.1.5 adds the minimum as its own case', () => {
    place({ ...SHED, site: { place: 'Capital', wind_speed_m_s: 30, exposure: 'B', seismic_zone: 0 } });
    expect(casesOf('E')).toHaveLength(0);
    const minimum = casesOf('W').filter((c) => c.name.includes('2.1.5'));
    expect(minimum.length).toBeGreaterThan(0);
    const mx = minimum.find((c) => c.name.includes('X'))!;
    const { length } = box();
    // The truss stands 0,6 m deep at its ends, and its ridge 1,2 m over them.
    const edgeZ = 6 + 0.6, ridge = edgeZ + 1.2;
    expect(resultant(mx.id).x).toBeCloseTo(0.75 * length * edgeZ + 0.4 * length * (ridge - edgeZ), 3);
  });

  it('without a place carries gravity alone: dead load and roof live load', () => {
    place(SHED);
    expect([...new Set(modelStore.model.loadCases.map((c) => c.type))].sort()).toEqual(['D', 'Lr']);
    expect(modelStore.combinations.map((c) => c.name)).toEqual(expect.arrayContaining(['1.4 D', '1.2 D + 1.6 Lr']));
  });

  it('skips the wind from the other side only where the shed is its own mirror image', () => {
    place({ ...SHED, site: NEUQUEN });
    const m = { nodes: modelStore.nodes, elements: modelStore.elements, sections: modelStore.sections, materials: modelStore.materials } as never;
    expect(symmetric(m, 'y')).toBe(true);
    const dirs = casesOf('W').map((c) => c.name);
    expect(dirs.some((n) => n.includes('−Y'))).toBe(false);
    expect(dirs.some((n) => n.includes('+Y'))).toBe(true);
  });

  it('on a single slope loads each long wall up to its own roof edge, and the wind from both sides', () => {
    place({ ...SHED, truss: { ...SHED.truss, monopitch: true }, site: NEUQUEN });
    const dirs = casesOf('W').map((c) => c.name);
    expect(dirs.some((n) => n.includes('−X')), dirs.join(' | ')).toBe(true);
    const xs = [...modelStore.nodes.values()].map((n) => n.x);
    const maxX = Math.max(...xs);
    const tops = [...modelStore.nodes.values()].filter((n) => Math.abs(n.x - maxX) < 1e-3).map((n) => Z(n));
    const highTop = Math.max(...tops);
    expect(highTop).toBeGreaterThan(6 + 0.5);
    const atHighEdge = new Set([...modelStore.nodes.values()].filter((n) => Math.abs(n.x - maxX) < 1e-3 && Math.abs(Z(n) - highTop) < 1e-3).map((n) => n.id));
    const wx = casesOf('W').find((c) => c.name.includes('−X') && c.name.includes('+'))!;
    // The end frames' nodes there also take the gable walls, along Y.
    const band = modelStore.loads.filter((l) => l.type === 'nodal3d' && (l.data as { caseId: number }).caseId === wx.id && atHighEdge.has((l.data as { nodeId: number }).nodeId) && (l.data as { fx: number }).fx !== 0);
    expect(band.length).toBeGreaterThan(0);
    expect(band.every((l) => ((l.data as { fx: number }).fx) < 0)).toBe(true);
  });

  it('solves under all of it, and the review says which wind and earthquake, with the wind\'s uplift as the anchors\' to take', { timeout: 120_000 }, async () => {
    place({ ...SHED, site: NEUQUEN });
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    const r = await seniorReview();
    const lateral = r.items.find((i) => i.key === 'lateral')!;
    expect(lateral.status).toBe('ok');
    expect(lateral.detail).toMatch(/59/);
    expect(lateral.detail).toMatch(/V0/);
    const up = r.items.find((i) => i.key === 'uplift');
    if (up) expect(up.status).toBe('info');
    // The worst uplift traced: its support, the combination that lifts it and the factors in it.
    if (up) {
      let worst: { nodeId: number; fz: number; key: number } | null = null;
      for (const [key, res] of resultsStore.perCombo3D) for (const re of res.reactions) if (!worst || re.fz < worst.fz) worst = { nodeId: re.nodeId, fz: re.fz, key };
      const combo = modelStore.combinations.find((c) => c.id === worst!.key)!;
      expect(up.detail).toContain(`${worst!.nodeId}`);
      expect(up.detail).toContain(combo.name);
      const t = upliftTrace(worst!, true, true);
      expect(t.factors.map((f) => f.factor)).toEqual(combo.factors.filter((f) => f.factor !== 0).map((f) => f.factor));
      const summed = t.factors.reduce((acc, f) => acc + f.factor * (resultsStore.perCase3D.get(f.caseId)?.reactions.find((x) => x.nodeId === t.nodeId)?.fz ?? 0), 0);
      // Tension-only braces make it nonlinear: the factored cases add up to the combination solved whole within a few per cent.
      expect(Math.abs(summed + t.kn)).toBeLessThan(0.05 * t.kn + 1);
    }
  });
});

describe('a shed as it is built', () => {
  it('is named by its whole width: two spans of 30 m make a 60 m shed', () => {
    const { spec } = parseShed({ ...SHED, span_m: 30, spans: 2, bay_m: 5, frames: 11 });
    expect(generatedName(spec)).toMatch(/60 × 50 m$/);
    expect(generatedName(parseShed({ ...SHED, span_m: 30, bay_m: 5, frames: 11 }).spec)).toMatch(/30 × 50 m$/);
  });

  it('holds the bottom chords along the building at most every few metres, and ends the eave braces at the column heads', () => {
    const { spec, topology } = parseShed({ ...SHED, span_m: 20, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.5 } });
    const g = buildGenerated(spec, topology, generatedName(spec));
    const at = new Map(g.json.nodes.map((n) => [n.id, n]));
    const tie = g.json.sections.find((s) => s.name === TIE_PROFILE)!;
    const lines = [...new Set(g.json.elements.filter((e) => e.sectionId === tie.id).map((e) => at.get(e.nodeI)!.x))].sort((a, b) => a - b);
    const gaps = [0, ...lines, 20].slice(1).map((x, k, all) => x - (k ? all[k - 1]! : 0));
    expect(lines.length).toBeGreaterThanOrEqual(2);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(TIE_SPACING_M + 2);
    const bracing = g.json.elements.filter((_, k) => topology.members[k]?.role === 'bracing');
    expect(bracing.some((e) => {
      const [lo, hi] = [at.get(e.nodeI)!, at.get(e.nodeJ)!].sort((a, b) => a.z - b.z);
      return lo!.z < 1e-6 && hi!.z > 6 + 0.05;
    })).toBe(false);
  });

  it('gives the trusses\' bottom chord a section of its own, apart from the top chord', () => {
    const { spec, topology } = parseShed({ ...SHED, span_m: 20, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.5 } });
    const g = buildGenerated(spec, topology, generatedName(spec));
    const at = new Map(g.json.nodes.map((n) => [n.id, n]));
    const chords = g.json.elements.filter((_, k) => topology.members[k]?.role === 'chord');
    const level = (e: (typeof chords)[number]) => Math.max(at.get(e.nodeI)!.z, at.get(e.nodeJ)!.z);
    const eave = Math.min(...chords.map(level));
    const bottom = new Set(chords.filter((e) => level(e) <= eave + 1e-6).map((e) => e.sectionId));
    const top = new Set(chords.filter((e) => level(e) > eave + 1e-6).map((e) => e.sectionId));
    expect(bottom.size).toBe(1);
    expect(top.size).toBe(1);
    expect([...bottom][0]).not.toBe([...top][0]);
  });

  it('sizes a latticed column apart from the truss: its chords, posts and diagonals are sections of their own', () => {
    const { spec, topology } = parseShed({ ...SHED, columns: { kind: 'lattice' } });
    const g = buildGenerated(spec, topology, generatedName(spec));
    const at = new Map(g.json.nodes.map((n) => [n.id, n]));
    const chords = g.json.elements.filter((_, k) => topology.members[k]?.role === 'chord');
    const low = (e: (typeof chords)[number]) => Math.min(at.get(e.nodeI)!.z, at.get(e.nodeJ)!.z) < 6 - 1e-3;
    const column = new Set(chords.filter(low).map((e) => e.sectionId));
    const truss = new Set(chords.filter((e) => !low(e)).map((e) => e.sectionId));
    expect(column.size).toBe(1);
    expect(truss.size).toBe(2);
    expect(truss.has([...column][0]!)).toBe(false);
    const names = (ids: Set<number>) => g.json.sections.filter((x) => ids.has(x.id)).map((x) => x.name);
    expect(new Set(names(truss))).toEqual(new Set(names(column)));
  });

  it('checks no deflection on a member that only carries axial force', () => {
    place({ ...SHED, site: NEUQUEN });
    const truss = [...modelStore.elements.values()].filter((e) => e.type === 'truss').map((e) => e.id);
    return runGlobalSolve().then(() => {
      expect([...deflectionChecks(truss).rows.keys()]).toEqual([]);
    });
  }, 120_000);

  it('braces with angles by default; ties asked for are threaded round bars that keep D.1\'s limit until a pretension is declared', async () => {
    place({ ...SHED, site: NEUQUEN });
    expect([...modelStore.sections.values()].some((x) => x.name === 'RD 16')).toBe(false);
    place({ ...SHED, site: NEUQUEN, profiles: { bracing: 'RD 16' } });
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    const rod = [...modelStore.sections.values()].find((x) => x.name === 'RD 16')!;
    const ids = [...modelStore.elements.values()].filter((e) => e.sectionId === rod.id).map((e) => e.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.every((id) => modelStore.elements.get(id)!.behaviour === 'tensionOnly')).toBe(true);
    expect(ids.every((id) => modelStore.elements.get(id)!.tensionConnection?.i?.kind === 'threaded')).toBe(true);
    const { members } = membersFor(ids);
    const material = modelStore.materials.get(modelStore.elements.get(ids[0]!)!.materialId)!;
    const profile = catalogueProfileOf(rod)!;
    const v = verdictFor(profile, members, material, { sectionOf: (p) => candidateSection(p) as never })!;
    expect(v.memberRefusal).toBeUndefined();
    const worst = members.find((m) => m.elementId === v.elementId)!;
    const c = checkSteelMember(worst.elementId, worst.demand, candidateSection(profile) as never, material as never, worst.lengths, worst.segment)!;
    expect(c.tension?.status).not.toBe('held');
    expect(JSON.stringify(c.tension?.messages)).toContain('steel.tc.calc.threaded');
    // Working in tension only is no pretension: D.1 limits the bar, and says how it would be waived.
    const sl = (c as { slenderness?: { status: string; messages?: unknown } }).slenderness;
    expect(sl).toBeTruthy();
    expect(sl!.status).toBe('fail');
    expect(JSON.stringify(sl!.messages)).toContain('c301.slenderness.rodPretension');
    // Declared pretensioned on the member, the limit is waived as D.1 writes.
    const pre = checkSteelMember(worst.elementId, worst.demand, candidateSection(profile) as never, material as never, { ...worst.lengths, slenderness: { pretensioned: true } } as never, worst.segment)!;
    expect((pre as { slenderness?: unknown }).slenderness).toBeFalsy();
  }, 120_000);

  it('gives a tube its wall as web and flange, which the steel checks read', () => {
    const s = profileToSectionFull(ALL_PROFILES.find((p) => p.name === 'CF SHS 80x80x3')!);
    expect([s.tw, s.tf]).toEqual([0.003, 0.003]);
  });
});

const HOME = defaultRegulations();
const siteOf = (v: unknown) => parseSite(v, siteCodesOf(HOME));

describe('the site of a tool call', () => {
  it('takes the place and the codes\' values, with defaults where the codes have one', () => {
    expect(siteOf(NEUQUEN)).toEqual({
      place: 'Neuquén, Neuquén', enclosure: 'enclosed', codes: {
        'cirsoc102-2025': { basicSpeed: 58.8, exposure: 'C', siteAltitudeM: 0 }, 'cirsoc104-2005': { pg: 0 }, 'inpres103-2018': { zone: 2, site: 'SD', destinationGroup: 'B' },
      },
    });
    expect(siteOf(undefined)).toBeUndefined();
    expect(() => siteOf({ ...NEUQUEN, seismic_zone: 5 })).toThrow(/seismic_zone/);
    expect(() => siteOf({ ...NEUQUEN, wind_speed_m_s: 150 })).toThrow(/wind_speed_m_s/);
    expect(() => siteOf({ ...NEUQUEN, wind_speed_m_s: undefined })).toThrow(/wind_speed_m_s is required/);
    expect(() => siteOf({ ...NEUQUEN, place: ' ' })).toThrow(/place/);
  });

  it.each([
    ['Buenos Aires', 45, 55.1], ['Ciudad Autónoma de Buenos Aires', 45, 55.1], ['Capital Federal, Argentina', 45, 55.1], ['CABA', 45, 55.1], ['San Carlos de Bariloche, Río Negro', 46, 56.3], ['Neuquén, Neuquén', 48, 58.8],
    ['Rosario, Santa Fe', 50, 61.2], ['Mendoza', 39, 47.8], ['Tucumán', 40, 49], ['Comodoro Rivadavia, Chubut', 67.5, 82.7],
    ['Buenos Aires', 55.1, 55.1], ['Buenos Aires', 51.4, 51.4], ['Buenos Aires', 59.1, 59.1], ['Buenos Aires', 60, 60], ['Villa General Belgrano', 45, 45],
  ])('in %s a wind speed read as %d m/s is loaded as %d: CIRSOC 102-2025, Figure 1.5-1D, never the one of 2005', (place, read, loaded) => {
    expect(siteOf({ ...NEUQUEN, place, wind_speed_m_s: read })!.codes['cirsoc102-2025']!.basicSpeed).toBe(loaded);
  });

  it('tells the assistant the speeds in force', () => {
    const said = JSON.stringify(siteSchema(siteCodesOf(HOME)));
    expect(said).toContain('Buenos Aires 55.1');
    expect(said).not.toMatch(/e\.g\. Buenos Aires 45/);
  });

  it('shows the draft\'s values in the reader\'s decimals', async () => {
    await setLocale('es');
    try {
      const { spec } = parseShed({ ...SHED, site: { ...NEUQUEN, wind_speed_m_s: 57.5 } });
      const rows = new Map(generatedAssumptions(spec, '', 'F-24').map((a) => [a.key, a.value]));
      expect(rows.get('dead')).toBe('0,25 kN/m²');
      expect(rows.get('windSite')).toContain('velocidad del viento 57,5 m/s');
    } finally {
      await setLocale('en');
    }
  });

  it('keeps a wind speed or a zone the person changed by hand, for the draft and for the AI', () => {
    const { spec } = parseShed({ ...SHED, site: NEUQUEN });
    const edited = generatedWithEdits(spec, { 'site.wind_speed_m_s': 51, 'site.seismic_zone': 3.4 });
    expect(siteInput(edited.site!)).toMatchObject({ wind_speed_m_s: 51, seismic_zone: 3 });
    const call = withHandEdits({ name: 'create_shed', input: { ...SHED, site: NEUQUEN } }, edited as never, ['site.wind_speed_m_s', 'site.seismic_zone']);
    expect(call.input.site).toMatchObject({ wind_speed_m_s: 51, seismic_zone: 3, place: 'Neuquén, Neuquén' });
  });
});

describe('a shed drafted in Basic 3D', () => {
  it('solves its gravity loads with Basic\'s own self-weight, balanced, and is offered no PRO tool', { timeout: 120_000 }, async () => {
    uiStore.analysisMode = '3d';
    modelStore.clear(); historyStore.clear();
    try {
      place(SHED);
      expect(modelStore.analysis?.selfWeight ?? []).toEqual([]);
      expect(uiStore.includeSelfWeight).toBe(true);
      expect(await runGlobalSolve()).toMatchObject({ ok: true });
      const r = await seniorReviewWithSheet();
      expect(r.items.some((i) => i.key.startsWith('sanity-equilibrium'))).toBe(false);
      expect(r.items.some((i) => i.key.startsWith('steel-'))).toBe(false);
      expect(r.items.find((i) => i.key === 'lateral')?.status).toBe('info');
      const tools = toolDefinitions('3d', false, false) as unknown as Array<{ name: string; input_schema: { properties: Record<string, unknown> } }>;
      expect(tools.some((t) => t.name === 'compare_shed_options')).toBe(false);
      expect(tools.find((t) => t.name === 'create_shed')!.input_schema.properties.site).toBeUndefined();
      expect(buildPromptParts('es', '3d', undefined, undefined, undefined, false).system).not.toContain('compare_shed_options');
    } finally {
      uiStore.analysisMode = 'pro';
    }
  });
});


describe('an overhead crane\'s loads', () => {
  const CRANE = { ...SHED, clear_height_m: 8, frames: 4, crane: { rail_height_m: 6.5, capacity_t: 10, wheel_load_kn: 80, trolley_t: 2, operation: 'cab' } };
  const said = () => (modelStore.model.designData?.loadBasis as { assumptions?: Array<{ key: string; params?: Record<string, unknown> }> } | undefined)?.assumptions ?? [];
  const craneIds = () => new Set(casesOf('L').map((c) => c.id));

  /** A case's moment about the origin, kN·m: forces where they act (a patch at its middle, on the member's axis) and nodal moments. */
  function moment(caseId: number): { x: number; y: number; z: number } {
    const m = { x: 0, y: 0, z: 0 };
    const add = (x: number, y: number, z: number, fx: number, fy: number, fz: number) => { m.x += y * fz - z * fy; m.y += z * fx - x * fz; m.z += x * fy - y * fx; };
    for (const l of modelStore.loads) {
      const d = l.data as unknown as Record<string, number | undefined>;
      if (d.caseId !== caseId) continue;
      if (l.type === 'nodal3d') {
        const n = modelStore.nodes.get(d.nodeId!)!;
        add(n.x, n.y, Z(n), d.fx ?? 0, d.fy ?? 0, d.fz ?? 0);
        m.x += d.mx ?? 0; m.y += d.my ?? 0; m.z += d.mz ?? 0;
        continue;
      }
      const e = modelStore.elements.get(d.elementId!)!;
      const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
      const L = Math.hypot(b.x - a.x, b.y - a.y, Z(b) - Z(a));
      const len = (d.b ?? L) - (d.a ?? 0), t = ((d.a ?? 0) + len / 2) / L;
      add(a.x + t * (b.x - a.x), a.y + t * (b.y - a.y), Z(a) + t * (Z(b) - Z(a)), (d.qXI ?? 0) * len, (d.qYI ?? 0) * len, (d.qZI ?? 0) * len);
    }
    return m;
  }

  it('enumerate the crane\'s states over the runway\'s ends and middle, one position at a time, at full factor in every combination: a crane has no Lo for Exception 1', () => {
    place(CRANE);
    const crane = casesOf('L');
    // Frames at 0, 5, 10 and 15 m: six wheel positions (inwards at the ends, either side of the two middle frames) × eight states, and the middle runway beam's position and its mirror image × eight.
    expect(crane).toHaveLength(6 * 8 + 2 * 8);
    expect(crane.every((c) => c.alternatives === 'crane')).toBe(true);
    const heavy = 80 * 1.25, light = 80 - ((10 + 2) * 9.81) / 2;
    for (const c of crane) {
      const r = resultant(c.id);
      expect(r.z).toBeCloseTo(-2 * heavy - 2 * light, 3);
      expect(Math.abs(r.x)).toBeCloseTo(0.2 * (10 + 2) * 9.81, 3);
      expect(Math.abs(r.y)).toBeCloseTo(4 * 0.1 * 80, 3);
    }
    expect(new Set(crane.map((c) => { const r = resultant(c.id); return `${Math.sign(r.x)}${Math.sign(r.y)}`; }))).toEqual(new Set(['11', '1-1', '-11', '-1-1']));
    expect(new Set(crane.map((c) => c.name)).size).toBe(crane.length);
    const ids = craneIds();
    const withCrane = modelStore.model.combinations.filter((k) => k.factors.some((f) => ids.has(f.caseId)));
    expect(withCrane.length).toBeGreaterThan(0);
    for (const k of withCrane) {
      // One bridge: never two of its positions in one combination.
      const terms = k.factors.filter((f) => ids.has(f.caseId));
      expect(terms).toHaveLength(1);
      // §2.3.2 Exception 1 is for occupancies of Tabla 4.1 with Lo ≤ 5 kN/m²: the crane keeps 1,0 or more.
      expect(Math.abs(terms[0]!.factor)).toBeGreaterThanOrEqual(1);
    }
    const keys = said().map((a) => a.key);
    expect(keys).toEqual(expect.arrayContaining(['ai.crane.coverage', 'ai.crane.loads', 'ai.crane.leastWheel', 'ai.crane.companionFull', 'ai.crane.scope', 'ai.crane.wheelBaseAssumed']));
    expect(keys).not.toContain('ai.crane.trolleyMissing');
    expect(said().find((a) => a.key === 'ai.crane.coverage')?.params).toMatchObject({ cranes: '1', column: 48, runway: 16, total: 64 });
  });

  it('with wind and earthquake keep the crane at 1,0 beside them, and add its own weight to the seismic mass, not the lifted load', () => {
    place({ ...CRANE, site: NEUQUEN });
    const ids = craneIds();
    const wind = new Set(casesOf('W').map((c) => c.id)), quake = new Set(casesOf('E').map((c) => c.id));
    const site = siteOf(NEUQUEN);
    const beside = (set: Set<number>) => modelStore.model.combinations.filter((k) => k.factors.some((f) => ids.has(f.caseId)) && k.factors.some((f) => set.has(f.caseId)));
    expect(beside(wind).length).toBeGreaterThan(0);
    expect(beside(quake).length).toBeGreaterThan(0);
    for (const k of [...beside(wind), ...beside(quake)]) expect(Math.abs(k.factors.find((f) => ids.has(f.caseId))!.factor)).toBe(1);
    const runwayIds = new Set([...modelStore.elements.values()].filter((e) => modelStore.sections.get(e.sectionId)?.name?.startsWith('IPE 400')).map((e) => e.id));
    const model = { nodes: modelStore.nodes, elements: modelStore.elements, sections: modelStore.sections, materials: modelStore.materials };
    const purlins = new Set(modelStore.loads.filter((l) => l.type !== 'nodal3d' && (l.data as unknown as { caseId?: number }).caseId === casesOf('Lr')[0]!.id).map((l) => (l.data as unknown as { elementId: number }).elementId));
    const base = { model: model as never, roleOf: (id: number) => (runwayIds.has(id) ? 'craneBeam' : purlins.has(id) ? 'purlin' : undefined), clearHeight: 8, dead: 0, live: 0, site, codes: loadCodesAt(HOME, site) };
    const crane = { capacityT: 10, wheelLoadKn: 80, trolleyT: 2, leastWheelLoadKn: 25 };
    const without = shedLoadPlan(base).factors.seismicWeight!.value;
    const withCrane = shedLoadPlan({ ...base, crane, craneLayout: { spanM: 12, railHeightM: 6.5 } });
    expect(withCrane.factors.seismicWeight!.value - without).toBeCloseTo(2 * (80 + 25) - 10 * 9.81, 6);
    expect(withCrane.assumptions.map((a) => a.key)).toContain('ai.crane.seismicMass');
  });

  it('put each wheel where it stands along the runway, a wheel over a frame at its seat node', () => {
    place(CRANE);
    for (const c of casesOf('L')) {
      const at: number[] = [];
      for (const l of modelStore.loads) {
        const d = l.data as unknown as { caseId?: number; elementId: number; nodeId: number; fz?: number; a?: number; b: number };
        if (d.caseId !== c.id) continue;
        if (l.type === 'nodal3d') { if (d.fz) at.push(modelStore.nodes.get(d.nodeId)!.y); continue; }
        const e = modelStore.elements.get(d.elementId)!;
        const ni = modelStore.nodes.get(e.nodeI)!, nj = modelStore.nodes.get(e.nodeJ)!;
        at.push(ni.y + Math.sign(nj.y - ni.y) * ((d.a ?? 0) + d.b) / 2);
      }
      const ys = [...new Set(at.map((y) => Math.round(y * 20) / 20))].sort((p, q) => p - q);
      const wheels = ys.filter((y, k) => k === 0 || y - ys[k - 1]! > 0.11);
      expect(wheels).toHaveLength(2);
      expect(wheels[1]! - wheels[0]!).toBeCloseTo(3, 1);
    }
  });

  it('put the wheels at the same place on a runway beam drawn from its far end', () => {
    place(CRANE);
    const ids = craneIds();
    const runwayIds = new Set(modelStore.loads.filter((l) => l.type !== 'nodal3d' && ids.has((l.data as unknown as { caseId?: number }).caseId ?? -1)).map((l) => (l.data as unknown as { elementId: number }).elementId));
    const plan = (flip: boolean) => {
      const elements = new Map([...modelStore.elements].map(([id, e]) => [id, flip && runwayIds.has(id) ? { ...e, nodeI: e.nodeJ, nodeJ: e.nodeI } : e]));
      const model = { nodes: modelStore.nodes, elements, sections: modelStore.sections, materials: modelStore.materials };
      const p = shedLoadPlan({ model: model as never, roleOf: (id) => (runwayIds.has(id) ? 'craneBeam' : undefined), clearHeight: 8, dead: 0, live: 0, codes: loadCodesAt(HOME, undefined), crane: { capacityT: 10, wheelLoadKn: 80, trolleyT: 2 }, craneLayout: { spanM: 12, railHeightM: 6.5 } });
      return [
        ...p.distributed.filter((d) => runwayIds.has(d.elementId)).map((d) => {
          const e = elements.get(d.elementId)!, ni = modelStore.nodes.get(e.nodeI)!, nj = modelStore.nodes.get(e.nodeJ)!;
          return `${d.caseIndex ?? ''}|${ni.x.toFixed(2)}|${(ni.y + Math.sign(nj.y - ni.y) * ((d.a ?? 0) + (d.b ?? 0)) / 2).toFixed(3)}|${d.q.toFixed(3)}|${(d.qX ?? 0).toFixed(3)}|${(d.qY ?? 0).toFixed(3)}`;
        }),
        ...p.nodal.map((n) => `${n.caseIndex ?? ''}|${n.nodeId}|${n.fz.toFixed(3)}|${(n.mx ?? 0).toFixed(3)}|${(n.my ?? 0).toFixed(3)}`),
      ].sort();
    };
    const straight = plan(false);
    expect(straight.length).toBeGreaterThan(0);
    expect(plan(true)).toEqual(straight);
  });

  it('take the manufacturer\'s least wheel load when it is given, and say it is the manufacturer\'s', () => {
    place({ ...CRANE, crane: { ...CRANE.crane, least_wheel_load_kn: 25 } });
    for (const c of casesOf('L')) expect(resultant(c.id).z).toBeCloseTo(-2 * 80 * 1.25 - 2 * 25, 3);
    const keys = said().map((a) => a.key);
    expect(keys).toContain('ai.crane.leastWheelGiven');
    expect(keys).not.toContain('ai.crane.leastWheel');
    expect(() => parseShed({ ...CRANE, crane: { ...CRANE.crane, least_wheel_load_kn: 90 } })).toThrow(/least_wheel_load_kn/);
  });

  it('refuses before drawing a crane whose wheel base does not fit on the runway, and the review warns of a crane drawn without loads', async () => {
    expect(() => parseShed({ ...CRANE, frames: 2, bay_m: 2, crane: { ...CRANE.crane, wheel_base_m: 4 } })).toThrow(/does not fit on the 2 m runway/);
    expect(() => parseShed({ ...CRANE, crane: { ...CRANE.crane, wheel_base_m: 0.05 } })).toThrow(/wheel_base_m must be more than/);
    // Drawn anyway (a crane without its capacity, as the draft asks for it), the review says it has no loads.
    const { spec } = parseShed({ ...CRANE, crane: { rail_height_m: 6.5 } });
    placeGenerated(spec, '2026-12-08T10:00:00Z');
    expect(casesOf('L')).toHaveLength(0);
    modelStore.model.provenance = aiProvenance({ assistant: 'Stabileo AI', request: 'a shed with a crane', assumptions: [], params: spec as unknown as Record<string, unknown>, atIso: '2026-12-08T10:00:00Z' });
    expect(await runGlobalSolve({ acceptExperimental: true })).toMatchObject({ ok: true });
    expect((await seniorReview()).items.some((i) => i.key === 'crane-unloaded' || i.key === 'crane-estimated')).toBe(false);
  }, 60_000);

  it('on one 5 m bay with a 3 m wheel base load the crane where the rail lets it, and say the runway beam is short of its ideal position', () => {
    place({ ...CRANE, frames: 2, bay_m: 5 });
    expect(casesOf('L').length).toBeGreaterThan(0);
    expect(said().find((a) => a.key === 'ai.crane.runwayReach')?.params).toMatchObject({ percent: 98 });
  });

  it('without the manufacturer\'s wheel load or trolley, take the wheel load estimated from the capacity, and say both in the draft and the review', async () => {
    const { spec } = parseShed({ ...CRANE, frames: 2, crane: { rail_height_m: 6.5, capacity_t: 10 } });
    const placed = placeGenerated(spec, '2026-12-08T10:00:00Z');
    const crane = casesOf('L');
    // One bay: a wheel position inwards at each end, and the runway beam's position and its mirror, eight states each.
    expect(crane).toHaveLength(4 * 8);
    expect(resultant(crane[0]!.id).z).toBeCloseTo(-2 * 93 * 1.25 - 2 * (93 - (10 * 9.81) / 2), 3);
    expect(Math.abs(resultant(crane[0]!.id).x)).toBeCloseTo(0.2 * 10 * 9.81, 3);
    expect(said().map((a) => a.key)).toContain('ai.crane.trolleyMissing');
    expect(placed.assumptionKeys).toContain('generator.assume.craneWheelEstimated');
    expect(placed.assumptionKeys).not.toContain('generator.assume.craneLoadsMissing');
    modelStore.model.provenance = aiProvenance({ assistant: 'Stabileo AI', request: 'a shed with a crane', assumptions: [], params: spec as unknown as Record<string, unknown>, atIso: '2026-12-08T10:00:00Z' });
    expect(await runGlobalSolve({ acceptExperimental: true })).toMatchObject({ ok: true });
    const r = await seniorReview();
    expect(r.items.find((i) => i.key === 'crane-estimated')).toMatchObject({ status: 'warn' });
    expect(r.items.find((i) => i.title.includes('93 kN'))).toBeTruthy();
    expect(r.items.some((i) => i.key.startsWith('sanity-weight_per_area'))).toBe(false);
  }, 120_000);

  it('a crane drawn without its loads, as in a model made before they were generated, is warned about in the review, not as estimated', async () => {
    const { spec } = parseShed({ ...CRANE, frames: 2, crane: { rail_height_m: 6.5, capacity_t: 10 } });
    placeGenerated(spec, '2026-12-08T10:00:00Z');
    modelStore.model.provenance = aiProvenance({ assistant: 'Stabileo AI', request: 'a shed with a crane', assumptions: [], params: spec as unknown as Record<string, unknown>, atIso: '2026-12-08T10:00:00Z' });
    modelStore.batch(() => { for (const c of casesOf('L')) modelStore.removeLoadCase(c.id); });
    expect(await runGlobalSolve({ acceptExperimental: true })).toMatchObject({ ok: true });
    const old = await seniorReview();
    expect(old.items.find((i) => i.key === 'crane-unloaded')).toMatchObject({ status: 'warn' });
    expect(old.items.some((i) => i.key === 'crane-estimated')).toBe(false);
  }, 60_000);

  it('given the wheel load, the review asks for nothing about it', async () => {
    place({ ...CRANE, frames: 3 });
    expect(await runGlobalSolve({ acceptExperimental: true })).toMatchObject({ ok: true });
    const items = (await seniorReview()).items;
    expect(items.some((i) => i.key === 'crane-estimated' || i.key === 'crane-unloaded')).toBe(false);
    // The maker's figures not given are pending, and so is what the crane loads leave out: the review is not complete.
    expect(items.find((i) => i.key === 'crane-data')).toMatchObject({ status: 'pending' });
    expect(items.find((i) => i.key === 'crane-data')!.title).toMatch(/least wheel load.*wheel base/);
    expect(items.find((i) => i.key === 'crane-scope')).toMatchObject({ status: 'pending' });
    // A crane's lateral and braking forces are its own, not a live load filed sideways.
    expect(items.filter((i) => i.key.includes('gravity_case_horizontal')).map((i) => i.title)).toEqual([]);
  }, 120_000);

  it('refuses crane figures that cannot be: zero or negative, a least wheel above the largest given or estimated, spans the shed has not, more cranes than are enumerated', () => {
    const bad = (crane: Record<string, unknown>) => () => parseShed({ ...CRANE, crane: { ...CRANE.crane, ...crane } });
    expect(bad({ wheel_base_m: 0 })).toThrow(/wheel_base_m/);
    expect(bad({ capacity_t: -5 })).toThrow(/capacity_t/);
    expect(bad({ wheel_load_kn: 0 })).toThrow(/wheel_load_kn/);
    expect(bad({ trolley_t: -1 })).toThrow(/trolley_t/);
    expect(bad({ least_wheel_load_kn: -2 })).toThrow(/least_wheel_load_kn/);
    expect(() => parseShed({ ...CRANE, crane: { rail_height_m: 6.5, capacity_t: 10, least_wheel_load_kn: 120 } })).toThrow(/estimated/);
    // Figures no crane can have together: a wheel load too light for the capacity, wheels further apart than the moving load allows.
    expect(() => parseShed({ ...CRANE, crane: { ...CRANE.crane, wheel_load_kn: 40 } })).toThrow(/cannot carry 10 t lifted/);
    expect(() => parseShed({ ...CRANE, crane: { ...CRANE.crane, least_wheel_load_kn: 5 } })).toThrow(/differ by 75.0 kN/);
    expect(() => parseShed({ ...CRANE, crane: { ...CRANE.crane, in_spans: [2] } })).toThrow(/in_spans/);
    // Three cranes are 6 × 728 + 48 cases over six wheel positions: refused with the count, before anything is drawn.
    expect(() => parseShed({ ...CRANE, span_m: 12, spans: 3 })).toThrow(/3 cranes give 4416 crane cases/);
    expect(() => parseShed({ ...CRANE, span_m: 12, spans: 3, crane: { ...CRANE.crane, in_spans: [1, 3] } })).not.toThrow();
  });

  it('draws the reference shed however big its analysis, and the solve says it is past the browser\'s memory instead of starting, the model kept', async () => {
    const reference = { span_m: 30, spans: 2, bay_m: 5, frames: 11, clear_height_m: 10, columns: { kind: 'lattice' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 2 }, interpretation: 'x', crane: { rail_height_m: 8, capacity_t: 15 }, site: { place: 'Buenos Aires', wind_speed_m_s: 45, exposure: 'C', seismic_zone: 0 } };
    place(reference);
    expect(casesOf('L')).toHaveLength(352);
    const cost = analysisCost(modelStore.model);
    expect(cost.combinations).toBe(5306);
    expect(cost.bytes).toBeGreaterThan(cost.budget);
    const nodes = modelStore.nodes.size, loads = modelStore.loads.length;
    const r = await runGlobalSolve();
    expect(r.ok).toBe(false);
    expect(r.ok ? null : r.overBudget?.combinations).toBe(5306);
    expect(r.ok ? '' : r.error).toMatch(/5306/);
    expect(resultsStore.results3D).toBeNull();
    // Nothing was taken away to make it fit: the same structure and loads.
    expect(modelStore.nodes.size).toBe(nodes);
    expect(modelStore.loads.length).toBe(loads);
  }, 120_000);

  it('with a crane in span 2 of two loads only that span, numbered as the building numbers it, and blows the wind from both sides', () => {
    place({ ...CRANE, span_m: 12, spans: 2, frames: 3, site: { ...NEUQUEN, seismic_zone: 0 }, crane: { ...CRANE.crane, in_spans: [2] } });
    const ids = craneIds();
    const loadedXs = new Set<number>();
    for (const l of modelStore.loads) {
      const d = l.data as unknown as { caseId?: number; elementId: number; nodeId: number };
      if (!ids.has(d.caseId ?? -1)) continue;
      loadedXs.add(+(l.type === 'nodal3d' ? modelStore.nodes.get(d.nodeId)! : modelStore.nodes.get(modelStore.elements.get(d.elementId)!.nodeI)!).x.toFixed(2));
    }
    expect([...loadedXs].every((x) => x > 12)).toBe(true);
    expect(said().find((a) => a.key === 'ai.crane.coverage')?.params).toMatchObject({ cranes: '2' });
    expect(casesOf('L').every((c) => c.name.includes('2: '))).toBe(true);
    // The crane in one span breaks the mirror across: the wind from −X is a case of its own.
    const across = casesOf('W').map((c) => c.name).filter((n) => /[+−]X/.test(n));
    expect(across.some((n) => n.includes('+X'))).toBe(true);
    expect(across.some((n) => n.includes('−X'))).toBe(true);
  });

  it('solves a crane model only once the person accepts its combination as experimental, for that model', async () => {
    place({ ...CRANE, frames: 2, bay_m: 5 });
    const refused = await runGlobalSolve();
    expect(refused.ok).toBe(false);
    expect(refused.ok ? undefined : refused.experimental).toBe(true);
    expect(resultsStore.results3D).toBeNull();
    expect(await runGlobalSolve({ acceptExperimental: true })).toMatchObject({ ok: true });
    // The review says the combination is experimental, solved or not.
    expect((await seniorReview()).items.find((i) => i.key === 'crane-combination')).toMatchObject({ status: 'pending' });
    // Accepted for this model, its own edits included (a correction writes profiles); another model asks again.
    const n = [...modelStore.nodes.values()][0]!;
    modelStore.updateNode(n.id, n.x, n.y, (n.z ?? 0) + 0.001);
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    place({ ...CRANE, frames: 2, bay_m: 5 });
    expect((await runGlobalSolve()).ok).toBe(false);
  }, 120_000);

  it('solves with the crane patterns in the combinations, each case in equilibrium of forces and moments with what is drawn', async () => {
    place({ ...CRANE, frames: 3 });
    const outcome = await runGlobalSolve({ acceptExperimental: true });
    expect(outcome.ok, outcome.ok ? '' : outcome.error).toBe(true);
    for (const c of casesOf('L').filter((_, k) => k % 7 === 0)) {
      const f = resultant(c.id), m = moment(c.id);
      const reactions = resultsStore.perCase3D.get(c.id)!.reactions;
      const sum = { fx: 0, fy: 0, fz: 0, mx: 0, my: 0, mz: 0 };
      for (const r of reactions) {
        const n = modelStore.nodes.get(r.nodeId)!;
        sum.fx += r.fx; sum.fy += r.fy; sum.fz += r.fz;
        sum.mx += r.mx + n.y * r.fz - Z(n) * r.fy; sum.my += r.my + Z(n) * r.fx - n.x * r.fz; sum.mz += r.mz + n.x * r.fy - n.y * r.fx;
      }
      expect(sum.fx).toBeCloseTo(-f.x, 3); expect(sum.fy).toBeCloseTo(-f.y, 3); expect(sum.fz).toBeCloseTo(-f.z, 3);
      expect(sum.mx).toBeCloseTo(-m.x, 2); expect(sum.my).toBeCloseTo(-m.y, 2); expect(sum.mz).toBeCloseTo(-m.z, 2);
    }
  }, 120_000);
});

describe('the draft says how the shed is braced', () => {
  it('names the bracing profile drawn, angles by default, not round-bar ties', () => {
    const { spec } = parseShed({ span_m: 20, bay_m: 6, frames: 5, clear_height_m: 7, interpretation: 'shed' });
    const asBuilt = generatedAssumptions(spec, 'a shed', 'F-24').find((a) => a.key === 'asBuilt')!.value;
    expect(spec.profiles.bracing).toBe('L 50x50x5');
    expect(asBuilt).toContain('L 50x50x5');
    expect(asBuilt).not.toMatch(/round-bar/);
  });
});
