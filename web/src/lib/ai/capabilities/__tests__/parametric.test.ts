import { describe, it, expect, beforeEach } from 'vitest';
import { buildGenerated, generatedName, generatedSummary, parseShed, parseStructure, parseTruss, startingProfiles, topologyOf, ROOF_DEAD_DEFAULT } from '../parametric';
import { ROOF_LIVE_CIRSOC } from '../../project-aids';
import { outcomeFromToolCall } from '../build-model';
import { toolDefinitions } from '../registry';
import { resolveProfile } from '../../../engine/generators/profile-resolve';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { placeGenerated } from '../../generated-place';
import { runGlobalSolve } from '../../../engine/live-calc';
import { resultsStore } from '../../../store/results.svelte';
import { uiStore } from '../../../store';
import type { ShedParams } from '../../../engine/generators/shed';
import { catalogueProfileOf, writeProfile } from '../../../store/steel-optimise.svelte';
import { ALL_PROFILES } from '../../../data/steel-profiles';
import { memberFlanges, type SteelBracing } from '../../../engine/steel/flange-bracing';
import { memberLengths } from '../../../engine/steel/unbraced-length';

const SHED = { span_m: 20, bay_m: 6, frames: 6, clear_height_m: 7, truss: { kind: 'trapezoidal', web: 'warren', rise_m: 2 }, interpretation: 'A shed.' };

type Load = { type: string; data: Record<string, number> };
const total = (loads: Load[], caseId: number, lengthOf: (id: number) => number) => loads.filter((l) => l.data.caseId === caseId).reduce((sum, l) => sum + (l.type === 'nodal3d' ? -l.data.fz! : -l.data.qZI! * lengthOf(l.data.elementId!)), 0);

describe('the app\'s generators as tools for the AI', () => {
  it('a shed comes out of the tested generator with a profile for every member and the roof loads it was given', () => {
    const { spec, topology } = parseShed({ ...SHED, dead_load: 0.3, profiles: { chord: 'IPE 160', purlin: 'C 999' } });
    expect(spec.generator).toBe('shed');
    expect((spec.params as ShedParams).truss.webPattern).toBe('warren');
    expect(topology.members.length).toBeGreaterThan(300);
    expect(spec.profiles.chord).toBe('IPE 160');
    expect(spec.profilesGiven).toEqual(['chord']);
    expect(spec.replaced).toEqual([{ role: 'purlin', asked: 'C 999', used: 'UPN 120' }]);
    expect([spec.deadLoad, spec.liveLoad]).toEqual([0.3, ROOF_LIVE_CIRSOC]);
  });

  it('puts the whole roof load on the purlins: the dead load over the roof surface, the live load over its plan', () => {
    const { spec, topology } = parseShed(SHED);
    const g = buildGenerated(spec, topology, generatedName(spec));
    const nodes = new Map(g.json.nodes.map((n) => [n.id, n]));
    const length = (id: number) => { const e = g.json.elements.find((x) => x.id === id)!; const a = nodes.get(e.nodeI)!, b = nodes.get(e.nodeJ)!; return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); };
    const longway = 6 * 5;
    const slope = 2 * Math.hypot(10, 2);
    expect(total(g.json.loads as Load[], 1, length)).toBeCloseTo(ROOF_DEAD_DEFAULT * slope * longway, 6);
    expect(total(g.json.loads as Load[], 2, length)).toBeCloseTo(ROOF_LIVE_CIRSOC * 20 * longway, 6);
    expect(g.json.loads.every((l) => l.type === 'distributed3d' && l.data.frame === 'global')).toBe(true);
  });

  it('without purlins, puts it on the top-chord panel points of every frame', () => {
    const { spec } = parseShed({ ...SHED, bracing: { roof: false } });
    (spec.params as ShedParams).purlins = false;
    const g = buildGenerated(spec, topologyOf(spec), 'x');
    expect(g.json.loads.every((l) => l.type === 'nodal3d')).toBe(true);
    expect(total(g.json.loads as Load[], 2, () => 0)).toBeCloseTo(ROOF_LIVE_CIRSOC * 20 * 30, 6);
  });

  it('a truss on its own takes the roof over its spacing; a dome takes no loads', () => {
    const truss = parseTruss({ span_m: 15, kind: 'trapezoidal', spacing_m: 4, live_load: 1 });
    const g = buildGenerated(truss.spec, truss.topology, 'x');
    expect(total(g.json.loads as Load[], 2, () => 0)).toBeCloseTo(1 * 15 * 4, 6);
    const dome = parseStructure({ kind: 'dome', params: { baseRadius: 12, rise: 5 } });
    expect(dome.spec.deadLoad).toBeNull();
    expect(buildGenerated(dome.spec, dome.topology, 'x').json.loads).toEqual([]);
  });

  it('starts every role on a profile the catalogue has', () => {
    for (const span of [8, 15, 22, 28, 40]) for (const p of Object.values(startingProfiles('shed', { spanM: span, bayM: span / 3, heightM: span / 3 }))) {
      expect(resolveProfile(p), p).toBeTruthy();
    }
  });

  it('refuses parameters the generator does not accept, saying which', () => {
    expect(() => parseShed({ ...SHED, frames: 1 })).toThrow();
    expect(() => parseShed({ ...SHED, span_m: undefined })).toThrow(/span_m is required/);
    expect(() => parseShed({ ...SHED, truss: { kind: 'gothic' } })).toThrow(/truss.kind must be one of/);
  });

  it('is answered as a generated draft and offered in a space model only, the truss in a plane one too', () => {
    const o = outcomeFromToolCall('create_shed', SHED, undefined, true);
    expect(o).toMatchObject({ kind: 'generated', message: 'A shed.' });
    expect(o!.kind === 'generated' && o!.changeSummary).toMatch(/20 m.*6.*6 m.*7 m/);
    const names = (mode: string) => toolDefinitions(mode, false, true).map((t) => t.name);
    expect(names('3d')).toEqual(expect.arrayContaining(['create_shed', 'create_roof_truss', 'create_structure']));
    expect(names('2d')).toContain('create_roof_truss');
    expect(names('2d')).not.toContain('create_shed');
    for (const mode of ['2d', '3d', 'pro']) for (const hasModel of [false, true]) for (const pro of [false, true]) {
      const list = toolDefinitions(mode, hasModel, pro).map((t) => t.name);
      expect(new Set(list).size, `${mode} ${hasModel} ${pro}: ${list.join(', ')}`).toBe(list.length);
    }
  });
});

describe('a shed with an overhead crane, asked of the AI', () => {
  it('places the runway on the crane legs, sizes it from the bay and says so', () => {
    const { spec, topology } = parseShed({ ...SHED, clear_height_m: 9, crane: { rail_height_m: 7 } });
    expect((spec.params as { crane: unknown }).crane).toEqual({ railHeightM: 7 });
    expect(topology.members.filter((m) => m.role === 'craneBeam').length).toBeGreaterThan(0);
    expect(spec.profiles.craneBeam).toMatch(/^IPE /);
    expect(generatedSummary(spec, topology)).toMatch(/7 m/);
  });

  it('puts the runway on brackets of solid columns, and refuses a rail with no room under the roof', () => {
    const { topology, spec } = parseShed({ ...SHED, clear_height_m: 8, columns: { kind: 'solid' }, crane: { rail_height_m: 6 } });
    expect(topology.members.some((m) => m.role === 'bracket')).toBe(true);
    expect(spec.profiles.bracket).toBeTruthy();
    expect(() => parseShed({ ...SHED, clear_height_m: 6, crane: { rail_height_m: 6.2 } })).toThrow(/craneRailTooHigh/);
  });
});

describe('a generated draft on the canvas', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('replaces the model in one undo step, with its loads and self-weight in the dead case', () => {
    uiStore.analysisMode = 'pro';
    modelStore.addNode(0, 0, 0);
    const { spec, topology } = parseShed(SHED);
    const placed = placeGenerated(spec, '2026-12-08T10:00:00Z');
    // The generator's members, and the diagonal each lone brace's panel gets to make it a cross.
    expect(modelStore.elements.size).toBeGreaterThan(topology.members.length);
    const ids = [...modelStore.elements.keys()].sort((a, b) => a - b);
    const bracing = ids.filter((_, k) => topology.members[k]?.role === 'bracing');
    expect(bracing.every((id) => modelStore.elements.get(id)!.behaviour === 'tensionOnly')).toBe(true);
    expect(modelStore.loads.length).toBeGreaterThan(0);
    const dead = modelStore.model.loadCases.find((c) => c.type === 'D')!;
    expect(modelStore.analysis?.selfWeight?.[0]?.caseId).toBe(dead.id);
    expect(placed.assumptionKeys.length).toBeGreaterThan(0);
    historyStore.undo();
    expect(modelStore.elements.size).toBe(0);
    expect(modelStore.nodes.size).toBe(1);
  });

  it('solves as it comes: a shed with lattice columns and one with solid ones, under their roof loads', { timeout: 60000 }, async () => {
    uiStore.analysisMode = 'pro';
    for (const columns of [{ kind: 'lattice' }, { kind: 'solid' }]) {
      modelStore.clear(); historyStore.clear(); resultsStore.clear();
      const { spec } = parseShed({ ...SHED, frames: 4, columns });
      placeGenerated(spec, '2026-12-08T10:00:00Z');
      const out = await runGlobalSolve();
      expect(out, JSON.stringify(columns)).toMatchObject({ ok: true });
      expect(resultsStore.results3D, JSON.stringify(columns)).toBeTruthy();
    }
  });

  it('reads the lower flange of its solid beams free along the slope and that of its purlins held at every frame, whichever is heavier', () => {
    for (const purlin of ['IPE 160', 'IPE 300']) {
      modelStore.clear(); historyStore.clear();
      const { spec } = parseShed({ span_m: 16, bay_m: 6, frames: 4, clear_height_m: 5, truss: { kind: 'rolledPortal', rise_m: 1, panels: 8 }, profiles: { rafter: 'IPE 300', purlin }, interpretation: 'x' });
      placeGenerated(spec, 'x');
      const m = modelStore.model as never, flanges = memberFlanges(m, memberLengths(m));
      const read = (holds: (b: SteelBracing) => boolean) => [...new Set([...modelStore.elements.values()].filter((e) => e.bracing && holds(e.bracing)).map((e) => +flanges.get(e.id)!.bottom.Lb.toFixed(2)))];
      expect(read((b) => Array.isArray(b.bottom) && b.bottom.length === 0), purlin).toEqual([8.06]);
      expect(read((b) => Array.isArray(b.bottom) && b.bottom.length === 1), purlin).toEqual([3]);
    }
  });

  it('is steel of a catalogued grade, with the strength the checks need, and declares the connections it assumes', () => {
    const { spec } = parseShed({ ...SHED, frames: 3, steel_grade: 'F-36', profiles: { bracing: 'RD 16' } });
    expect(spec.gradeId).toBe('iram-f36');
    expect(parseShed({ ...SHED, frames: 3, steel_grade: 'X-99' }).spec).toMatchObject({ gradeId: 'iram-f24', gradeAsked: 'X-99' });
    placeGenerated(spec, 'x');
    const mat = [...modelStore.materials.values()].find((m) => m.name === 'F-36')!;
    expect(mat).toMatchObject({ fy: 360, fu: 520 });
    const angles = [...modelStore.elements.values()].filter((e) => modelStore.sections.get(e.sectionId)!.name.startsWith('L '));
    expect(angles.length).toBeGreaterThan(0);
    expect(angles.every((e) => e.tensionConnection?.i?.kind === 'welded' && e.tensionConnection.i.connected === 'legH' && e.angleCompression?.endCondition === 'e5aLong')).toBe(true);
    // Round-bar ties are threaded at their ends; every other member is joined by all its elements.
    const rods = [...modelStore.elements.values()].filter((e) => modelStore.sections.get(e.sectionId)!.name.startsWith('RD '));
    expect(rods.length).toBeGreaterThan(0);
    expect(rods.every((e) => e.tensionConnection?.i?.kind === 'threaded' && e.tensionConnection.j?.kind === 'threaded')).toBe(true);
    expect(rods.some((e) => (e as { steelSlenderness?: { pretensioned?: boolean } }).steelSlenderness?.pretensioned)).toBe(false);
    const others = [...modelStore.elements.values()].filter((e) => !angles.includes(e) && !rods.includes(e));
    expect(others.every((e) => { const j = e.tensionConnection?.j; return !!j && j.kind !== 'threaded' && j.connected === 'all'; })).toBe(true);
  });

  it('can be sized by the optimiser: a generator\'s one-profile section is that catalogue profile, renamed in its composition', () => {
    const { spec } = parseShed({ ...SHED, frames: 3 });
    placeGenerated(spec, 'x');
    const sec = [...modelStore.sections.values()].find((x) => x.name === spec.profiles.chord)!;
    expect(sec.composition).toMatchObject({ arrangement: 'single', profileName: sec.name });
    expect(catalogueProfileOf(sec)?.name).toBe(sec.name);
    expect(catalogueProfileOf({ ...sec, composition: { profileName: sec.name, arrangement: 'backToBack', gapMm: 10 } } as never)).toBeNull();
    const users = [...modelStore.elements.values()].filter((e) => e.sectionId === sec.id).map((e) => e.id);
    writeProfile(sec.id, users, ALL_PROFILES.find((p) => p.name === 'IPE 200')!, true);
    expect(modelStore.sections.get(sec.id)).toMatchObject({ name: 'IPE 200', composition: { profileName: 'IPE 200', arrangement: 'single' } });
  });
});
