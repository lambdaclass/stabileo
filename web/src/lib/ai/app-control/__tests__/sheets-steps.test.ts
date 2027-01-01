import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FAMILY_STACKS } from '../../../codes/families/stacks';
import { runGlobalSolve } from '../../../engine/live-calc';
import { initSolver } from '../../../engine/wasm-solver';
import { t } from '../../../i18n';
import { draftBuilding } from '../../../pro/ai-building/draft';
import { parseBuildingSpec } from '../../../pro/ai-building/spec';
import { historyStore, modelStore, resultsStore, uiStore } from '../../../store';
import { designData } from '../../../store/design-data';
import { fireSettings } from '../../../store/fire';
import { floorVibration } from '../../../store/floor-vibration';
import { otherSheets } from '../../../store/other-sheets.svelte';
import { rcSheetsNav } from '../../../store/rc-sheets-nav.svelte';
import { regulationsStore } from '../../../store/regulations.svelte';
import { seismicSettings } from '../../../store/seismic-design.svelte';
import { setCouplingChoice } from '../../../store/special-elements';
import { STEEL_SHEET_TABS, steelSheetsNav } from '../../../store/steel-sheets-nav.svelte';
import { steelSheets } from '../../../store/steel-sheets.svelte';
import { sheetTabs } from '../../../../components/pro/steel-sheets/tabs';
import { appToolPrompt, parseAppCall } from '../../capabilities/app-tool';
import { parseShed } from '../../capabilities/parametric';
import { placeGenerated } from '../../generated-place';
import { jointDesignStore } from '../../../store/joint-design.svelte';
import { equalizeJointPlates, jointsReport } from '../../../store/joint-typology';
import { publishCombinations3D } from '../../../store/active-results';
import { deserializeProject, serializeProject } from '../../../store/file';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../../data/steel-profiles';
import { commandDocs, runApp } from '..';
import { packed } from '../sheets';

const host = { draft: false, apply: async () => ({ ok: true }), discard: () => {} };
const run = async (command: string, settings?: unknown) => (await runApp(parseAppCall({ steps: [settings ? { command, settings } : command] }, commandDocs()), host, () => true)).done[0]!;
const brazil = () => { regulationsStore.requestStack(FAMILY_STACKS.brazil); regulationsStore.applyPending('loadRegulation'); };

/** A timber post, a steel beam and a hollow steel post, solved under a load at the corner, with Brazil's codes. */
function portal() {
  modelStore.clear(); historyStore.clear(); resultsStore.clear();
  brazil();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  const wood = modelStore.addMaterial({ name: 'Eucalipto', e: 14500, nu: 0.3, rho: 7.5 } as never);
  const steel = modelStore.addMaterial({ name: 'F-36', e: 200000, nu: 0.3, rho: 78.5, fy: 355, fu: 500 } as never);
  const rect = modelStore.addSection({ name: 'T 20x30', a: 0.06, iz: 2e-4, iy: 4.5e-4, j: 4.7e-4, b: 0.2, h: 0.3, shape: 'rect' } as never);
  const ibeam = modelStore.addSection({ name: 'IPE 300', a: 0.00538, iy: 8.356e-5, iz: 6.04e-6, j: 2.01e-7, b: 0.15, h: 0.3, tw: 0.0071, tf: 0.0107, shape: 'I' } as never);
  const tube = modelStore.addSection({ name: 'RHS 200x8', a: 0.006144, iz: 3.78e-5, iy: 3.78e-5, j: 6e-5, b: 0.2, h: 0.2, t: 0.008, shape: 'RHS' } as never);
  const n = [[0, 0], [0, 3], [5, 3], [5, 0]].map(([x, z]) => modelStore.addNode(x!, 0, z!));
  const ids = ([[0, 1, wood, rect], [1, 2, steel, ibeam], [3, 2, steel, tube]] as const).map(([i, j, m, s]) => {
    const e = modelStore.addElement(n[i]!, n[j]!, 'frame');
    modelStore.updateElementMaterial(e, m); modelStore.updateElementSection(e, s);
    return e;
  });
  modelStore.addSupport(n[0]!, 'fixed3d'); modelStore.addSupport(n[3]!, 'fixed3d');
  modelStore.addNodalLoad3D(n[1]!, 5, 0, -30, 0, 0, 0);
  modelStore.addDistributedLoad3D(ids[1]!, 0, 0, -10, -10);
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  return { wood, post: ids[0]!, beam: ids[1]!, tube: ids[2]! };
}

/** Two bays of 8 m of secondary steel beams at each third of a 9 m main beam, solved by case, with Brazil's codes. */
async function steelFloor(): Promise<void> {
  modelStore.clear(); historyStore.clear(); resultsStore.clear();
  brazil();
  for (const c of modelStore.loadCases.slice(1)) modelStore.removeLoadCase(c.id);
  const dead = modelStore.loadCases[0]!.id, live = modelStore.addLoadCase('L', 'L');
  const steel = modelStore.addMaterial({ name: 'A572', e: 200000, nu: 0.3, rho: 0, fy: 345 } as never);
  const section = modelStore.addSection({ name: 'IPE 400', a: 8.45e-3, iy: 2.313e-4, iz: 1.3e-5, j: 5e-7, b: 0.18, h: 0.4, tw: 0.0086, tf: 0.0135, shape: 'I', fabrication: 'rolled' } as never);
  const n = new Map<string, number>(), at = (x: number, y: number) => { const k = `${x},${y}`; if (!n.has(k)) n.set(k, modelStore.addNode(x, y, 4)); return n.get(k)!; };
  const add = (p: number, q: number, load = false) => {
    const id = modelStore.addElement(p, q, 'frame');
    modelStore.updateElementMaterial(id, steel); modelStore.updateElementSection(id, section);
    if (load) { modelStore.addDistributedLoad3D(id, 0, 0, -9, -9, undefined, undefined, dead); modelStore.addDistributedLoad3D(id, 0, 0, -6, -6, undefined, undefined, live); }
  };
  for (const y of [0, 8, 16]) for (const x of [0, 3, 6]) add(at(x, y), at(x + 3, y));
  for (const x of [3, 6]) { add(at(x, 0), at(x, 8), true); add(at(x, 16), at(x, 8), true); }
  for (const x of [0, 9]) for (const y of [0, 8, 16]) modelStore.addSupport(at(x, y), 'fixed3d');
  expect(await runGlobalSolve()).toMatchObject({ ok: true });
  historyStore.clear();
}

/** A steel shed of three frames with trussed roofs, solved. */
async function shed(): Promise<void> {
  modelStore.clear(); historyStore.clear(); resultsStore.clear();
  const { spec } = parseShed({ span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 } });
  placeGenerated(spec, '2026-12-29T10:00:00Z');
  expect(await runGlobalSolve()).toMatchObject({ ok: true });
}

const steps = () => historyStore.undoCount;
const solved = () => resultsStore.results3D !== null || resultsStore.perCase3D.size > 0;

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; });
afterEach(() => { vi.unstubAllGlobals(); steelSheets.clear(); modelStore.clear(); uiStore.analysisMode = '3d'; });

describe('each command of the sheets is one step to undo, and keeps the solve it does not change', () => {
  /** Each command with what it is asked, the steps it may take, and whether the solve must still be there. */
  const TABLE: Array<[name: string, command: string, settings: (p: ReturnType<typeof portal>) => unknown, steps: number, keepsSolve: boolean]> = [
    ['timber class and service', 'set_timber', (p) => ({ material: p.wood, class: 'nbr7190-t3-d40', humidity: 2 }), 1, true],
    ['service condition alone', 'set_timber', () => ({ humidity: 3 }), 1, true],
    ['two composite members', 'set_composite', (p) => ({ where: { ids: [p.tube, p.beam] }, as: 'filled', with: { fc: 30 } }), 1, true],
    ['fire rating', 'set_fire', () => ({ rMinutes: 60, exposure: 3, method: 'contour' }), 1, true],
    ['soft storeys', 'set_soft_storeys', () => ({ levels: [3], factor: 1.7 }), 1, true],
    ['a corbel', 'set_element', () => ({ kind: 'corbels', entry: { name: 'M1', bw: 0.3, h: 0.5, d: 0.45, av: 0.2, vu: 150 } }), 1, true],
    ['an opening', 'set_element', (p) => ({ kind: 'openings', entry: { elementId: p.beam, x: 1, lo: 0.3, ho: 0.1 } }), 1, true],
    ['an infill and its struts', 'set_element', (p) => ({ kind: 'infills', entry: { name: 'T1', columns: [p.post, p.tube], beam: p.beam, t: 0.15, em: 3000, strength: 4 }, struts: true }), 1, false],
    ['a sheet read', 'check_sheet', () => ({ sheet: 'timber' }), 0, true],
    ['the steel check', 'check_steel', () => undefined, 0, true],
    ['a design code', 'use_codes', () => ({ concrete: 'aci318-19' }), 1, true],
    ['the country already in force', 'use_codes', () => ({ country: 'BR' }), 0, true],
  ];
  it.each(TABLE)('%s: %s takes no more steps than said and keeps the solve it does not change', async (_name, command, settings, most, keepsSolve) => {
    const p = portal(), before = steps();
    expect(await run(command, settings(p))).toMatchObject({ ok: true });
    expect(steps() - before).toBe(most);
    expect(solved()).toBe(keepsSolve);
  });

  it('timber asks for what it lacks instead of saying done', async () => {
    const { wood } = portal();
    const before = steps();
    expect(await run('set_timber', { material: wood })).toMatchObject({ ok: false });
    expect(await run('set_timber', { class: 'nbr7190-t3-d40' })).toMatchObject({ ok: false });
    expect(await run('set_timber', { material: wood, class: 'nbr7190-t3-d41' }).catch((e: Error) => ({ ok: false, error: e.message }))).toMatchObject({ ok: false });
    expect(steps()).toBe(before);
  });

  it('an infill with its struts is one step, and so is taking it away', async () => {
    const { post, tube, beam } = portal();
    const members = modelStore.elements.size, before = steps();
    const made = await run('set_element', { kind: 'infills', entry: { name: 'T1', columns: [post, tube], beam, t: 0.15, em: 3000, strength: 4 }, struts: true });
    expect(made).toMatchObject({ ok: true, data: { id: 'ai-infills-1', struts: 2 } });
    expect(steps()).toBe(before + 1);
    expect(modelStore.elements.size).toBe(members + 2);
    historyStore.undo();
    expect(modelStore.elements.size).toBe(members);
    expect(designData().specialElements?.infills ?? []).toEqual([]);
    historyStore.redo();
    expect(designData().specialElements!.infills![0]!.strutIds).toHaveLength(2);
    const then = steps();
    expect(await run('set_element', { kind: 'infills', id: 'ai-infills-1', remove: true })).toMatchObject({ ok: true });
    expect(steps()).toBe(then + 1);
    expect(modelStore.elements.size).toBe(members);
    historyStore.undo();
    expect(modelStore.elements.size).toBe(members + 2);
  });

  it('a floor\'s settings for walking are one step on every level, read at the ratio of its sheet', async () => {
    await steelFloor();
    const before = steps();
    const read = await run('check_floor_vibration', { settings: { tc: 0.08, hF: 0.06, ceiling: true } });
    expect(read, JSON.stringify(read)).toMatchObject({ ok: true });
    expect(steps()).toBe(before + 1);
    expect(solved()).toBe(true);
    const row = floorVibration(steelSheets.sheet!.pieces)[0]!, bay = (read.data!.bays as Array<{ ratio: number; frequency: number; verdict: string }>)[0]!;
    expect(bay.ratio).toBe(row.governing!.ratio);
    expect(bay.frequency).toBe(row.governing!.f0);
    expect(bay.verdict).toBe(row.verdict);
    expect(read.data!.testing).toBe(t('rcSheets.testingNotice'));
    const level = (read.data!.levels as Array<{ level: string }>)[0]!.level;
    expect(await run('check_floor_vibration', { level: 'no such floor', settings: { ceiling: false } })).toMatchObject({ ok: false, error: expect.stringContaining(level) });
    expect(steps()).toBe(before + 1);
    historyStore.undo();
    expect(designData().steelSheets?.vibration ?? {}).toEqual({});
  });

  it('floor vibration says it needs Brazil\'s codes where they are not in force', async () => {
    await steelFloor();
    regulationsStore.requestStack(FAMILY_STACKS.cirsoc); regulationsStore.applyPending('loadRegulation');
    await steelSheets.setCode('cirsoc301-2018');
    expect(await run('check_floor_vibration')).toMatchObject({ ok: false, error: expect.stringContaining('NBR 8800') });
    expect(await run('open_sheet', { sheet: 'steel', tab: 'vibration' })).toMatchObject({ ok: false, error: expect.stringContaining('NBR 8800') });
  });

  it('a composite beam takes its slab steel and the cases cast before it hardens, in one step', async () => {
    const { beam } = portal();
    const dead = modelStore.loadCases[0]!, before = steps();
    expect(await run('set_composite', { where: { ids: [beam] }, as: 'beam', with: { fc: 30, bEff: 1.5, tc: 0.12, asT: 0.0005, construction: 'unshored' }, before_hardening: [dead.name] })).toMatchObject({ ok: true, data: { members: 1 } });
    expect(steps()).toBe(before + 1);
    expect(solved()).toBe(true);
    expect(modelStore.elements.get(beam)).toMatchObject({ composite: { kind: 'beam', asT: 0.0005 } });
    expect(designData().composite?.beforeHardening).toEqual([dead.id]);
    historyStore.undo();
    expect((modelStore.elements.get(beam) as { composite?: unknown }).composite).toBeUndefined();
    expect(designData().composite?.beforeHardening ?? []).toEqual([]);
    const beams = await run('set_composite', { where: { ids: [beam] }, as: 'beam', with: { fc: 30, bEff: 1.5, tc: 0.12, construction: 'unshored' } });
    expect(beams).toMatchObject({ ok: true });
    const lacks = ((await run('check_sheet', { sheet: 'composite' })).data!.worst as Array<{ missing?: string }>).map((w) => w.missing).join(' | ');
    expect(lacks).toContain('As/s');
    expect(commandDocs().find((c) => c.id === 'set_composite')!.says).toContain('asT?: As/s of the bars across the slab');
    expect(await run('set_composite', { before_hardening: ['no such case'] })).toMatchObject({ ok: false });
    expect(await run('set_composite', { where: { ids: [beam] } })).toMatchObject({ ok: false, error: 'name as with where' });
    expect(packed(['a-b1', 'a-b2', 'glulam', 'c10'])).toBe('a-b{1|2}, glulam, c{10}');
    expect(await run('set_composite', {})).toMatchObject({ ok: false });
  });

  it('fire keeps the steel\'s protection in metres, the concrete\'s least sizes and timber\'s charring, each call one step', async () => {
    portal();
    const before = steps();
    expect(await run('set_fire', { rMinutes: 60, protection: { name: 'Mortero', lambdaP: 0.12, dp: 20, cp: 1100, rhoP: 350 }, concrete: [{ kind: 'beam', r: 60, bMin: 120, aMin: 25 }], timber: { betaN: 0.7, d0: 7, kfi: 1.25 } })).toMatchObject({ ok: true });
    expect(steps()).toBe(before + 1);
    expect(solved()).toBe(true);
    expect(fireSettings()).toMatchObject({ rMinutes: 60, steel: { protection: { name: 'Mortero', dp: 0.02 } }, concreteTable: [{ kind: 'beam', r: 60, bMin: 0.12, aMin: 0.025 }], timber: { betaN: 0.7 } });
    expect(await run('set_fire', { exposure: 3, concrete: [{ kind: 'beam', r: 60, bMin: 150, aMin: 30 }, { kind: 'column', r: 60, bMin: 200, aMin: 30 }] })).toMatchObject({ ok: true });
    expect(fireSettings().steel).toMatchObject({ exposure: 3, protection: { dp: 0.02 } });
    expect(fireSettings().concreteTable).toEqual([{ kind: 'beam', r: 60, bMin: 0.15, aMin: 0.03 }, { kind: 'column', r: 60, bMin: 0.2, aMin: 0.03 }]);
    expect(await run('set_fire', { protection: 'none' })).toMatchObject({ ok: true });
    expect(fireSettings().steel).toEqual({ exposure: 3 });
    historyStore.undo(); historyStore.undo(); historyStore.undo();
    expect(fireSettings()).toEqual({});
  });

  it('capacity design takes its factors keeping the solve, and writes the inertias on the members as one step that asks for a new one', async () => {
    draftBuilding(parseBuildingSpec({
      axes_x: [0, 5], axes_y: [0, 5], levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3, columns: [[0, 0], [0, 1], [1, 0], [1, 1]], beams: [{ from: [0, 0], to: [1, 0] }, { from: [0, 1], to: [1, 1] }, { from: [0, 0], to: [0, 1] }, { from: [1, 0], to: [1, 1] }], slabs: [[0, 0]] }],
      column_section: { b: 0.4, h: 0.4 }, beam_section: { b: 0.2, h: 0.5 }, slab_thickness: 0.14, dead_load: 2, live_load: 2,
    }));
    historyStore.clear();
    expect(await run('set_seismic_design', { overstrength: 1.25, strong_column: 1.3, slab_flange: false, inertia: { primaryBeam: 0.35 } })).toMatchObject({ ok: true });
    expect(steps()).toBe(1);
    expect(seismicSettings()).toMatchObject({ overstrength: 1.25, strongColumn: 1.3, slabFlange: false, inertia: { primaryBeam: 0.35, primaryColumn: 0.7 } });
    const done = await run('set_seismic_design', { apply_inertia: true });
    expect(done).toMatchObject({ ok: true, data: { next: expect.stringContaining('solve again') } });
    expect((done.data as { members: number }).members).toBeGreaterThan(0);
    expect(steps()).toBe(2);
    expect([...modelStore.elements.values()].some((e) => (e as { stiffness?: { iy: number } }).stiffness?.iy === 0.35)).toBe(true);
    historyStore.undo();
    expect([...modelStore.elements.values()].some((e) => (e as { stiffness?: { iy: number } }).stiffness?.iy === 0.35)).toBe(false);
    expect(await run('set_seismic_design', {})).toMatchObject({ ok: false });
  });

  it('what a steel proposal must meet and the steel\'s seismic system are one step', async () => {
    portal();
    const before = steps();
    expect(await run('steel_criteria', { target: 0.9, max_depth: 400, moment_frame: 'special' })).toMatchObject({ ok: true });
    expect(steps()).toBe(before + 1);
    expect(solved()).toBe(true);
    expect(designData().steelSheets).toMatchObject({ criteria: { target: 0.9, maxDepth: 400 }, seismic: { moment: 'special' } });
    expect(await run('steel_criteria', { braced_frame: 'ordinary' })).toMatchObject({ ok: true });
    expect(designData().steelSheets!.seismic).toEqual({ moment: 'special', braced: 'ordinary' });
    expect(await run('steel_criteria', { moment_frame: 'none', braced_frame: 'none', max_depth: 0 })).toMatchObject({ ok: true });
    expect(designData().steelSheets!.seismic).toBeUndefined();
    expect(designData().steelSheets!.criteria).toEqual({ target: 0.9 });
    expect(await run('steel_criteria', {})).toMatchObject({ ok: false });
  });

  it('joints chosen by hand are kept: sized again only where named, and the reading says how many it replaced', async () => {
    await shed();
    expect(await run('design_joints')).toMatchObject({ ok: true, data: { joints: 60, proposed: 60 } });
    const typed = jointsReport().filter((j) => j.kind), mine = typed[0]!.nodeId, other = typed[1]!.nodeId;
    const plate = (node: number) => (jointDesignStore.choicesFor(node).typology!.params as { plateT: number }).plateT;
    const byHand = (node: number) => { const was = jointDesignStore.choicesFor(node).typology!; jointDesignStore.set(node, { typology: { ...was, params: { ...was.params, plateT: 40 } } }); };
    const proposed = plate(mine);
    byHand(mine); byHand(other);
    const plain = await run('design_joints');
    expect(plain).toMatchObject({ ok: true, data: { proposed: 0 } });
    expect(plain.data).not.toHaveProperty('replaced');
    expect(await run('design_joints', { again: true })).toMatchObject({ ok: false, error: expect.stringContaining('name the nodes') });
    expect([plate(mine), plate(other)]).toEqual([40, 40]);
    expect(await run('design_joints', { again: true, nodes: [mine] })).toMatchObject({ ok: true, data: { proposed: 1, replaced: 1, replacedNodes: [mine] } });
    expect([plate(mine), plate(other)]).toEqual([proposed, 40]);
  });

  it('making alike joints equal over one set by hand names it among the ones it changed', async () => {
    await shed();
    await run('design_joints');
    const section = (id: number) => modelStore.sections.get(modelStore.elements.get(id)!.sectionId)!.name;
    const kindOf = (j: { nodeId: number; elementIds: number[] }) => `${jointDesignStore.choicesFor(j.nodeId).typology!.kind}|${j.elementIds.map(section).sort().join('+')}`;
    const plate = (node: number) => (jointDesignStore.choicesFor(node).typology!.params as { plateT?: number }).plateT;
    const typed = jointsReport().filter((j) => j.kind && plate(j.nodeId) !== undefined);
    const mine = typed.find((j) => typed.some((o) => o.nodeId !== j.nodeId && kindOf(o) === kindOf(j)))!;
    const twin = typed.find((o) => o.nodeId !== mine.nodeId && kindOf(o) === kindOf(mine))!;
    const settled = await run('design_joints', { equalize: true });
    expect(settled.ok).toBe(true);
    const group = plate(twin.nodeId)!, was = jointDesignStore.choicesFor(mine.nodeId).typology!;
    jointDesignStore.set(mine.nodeId, { typology: { ...was, params: { ...was.params, plateT: group / 2 } } });
    expect(plate(mine.nodeId)).toBe(group / 2);
    const nothing = await run('design_joints');
    expect(nothing.data).not.toHaveProperty('replaced');
    expect(plate(mine.nodeId)).toBe(group / 2);
    const alike = await run('design_joints', { equalize: true });
    expect(plate(mine.nodeId)).toBe(group);
    expect(alike.data).toMatchObject({ replaced: 1, replacedNodes: [mine.nodeId], replacedSaid: expect.stringContaining('not undone') });
    expect(alike.data!.made_alike).toBeGreaterThan(0);
  });

  it('a coupling beam is one the walls make, and a dowel connection needs its force', async () => {
    const { beam } = portal();
    expect(await run('set_element', { kind: 'coupling', entry: { elementId: beam, alphaDeg: 30 } })).toMatchObject({ ok: false, error: expect.stringContaining('walls') });
    expect(await run('set_element', { kind: 'coupling' })).toMatchObject({ ok: false, error: expect.stringContaining('alphaDeg') });
    expect(await run('set_element', { kind: 'coupling', remove: true })).toMatchObject({ ok: false, error: t('ai.app.nothingThere') });
    expect(await run('set_element', { kind: 'coupling', remove: true, id: String(beam) })).toMatchObject({ ok: false, error: t('ai.app.nothingThere') });
    setCouplingChoice(beam, { alphaDeg: 30 });
    const before = steps();
    expect(await run('set_element', { kind: 'coupling', remove: true, id: String(beam) })).toMatchObject({ ok: true, data: { removed: String(beam) } });
    expect(designData().specialElements?.coupling ?? {}).toEqual({});
    expect(steps()).toBe(before + 1);
    const dowel = { name: 'U1', D: 12, Fyb: 310, lm: 90, ls: 45, Fem: 30, Fes: 30, shear: 'single', n: 4 };
    expect(await run('set_element', { kind: 'dowels', entry: dowel })).toMatchObject({ ok: false, error: expect.stringContaining('demand') });
    expect(await run('set_element', { kind: 'dowels', entry: { ...dowel, demand: 20 } })).toMatchObject({ ok: true, data: { id: 'ai-dowels-1' } });
    const read = await run('check_sheet', { sheet: 'elements' });
    expect(read.data).toMatchObject({ elements: 1 });
    expect((read.data!.worst as Array<{ ratio: number }>)[0]!.ratio).toBeGreaterThan(0);
  });

  it('a sheet opens full screen on the tab asked for', async () => {
    portal();
    expect(STEEL_SHEET_TABS).toEqual(sheetTabs(true));
    expect(await run('open_sheet', { sheet: 'steel', tab: 'joints' })).toMatchObject({ ok: true });
    expect(uiStore.proActiveTab).toBe('steelSheets');
    expect(steelSheetsNav.take()).toBe('joints');
    expect(await run('open_sheet', { sheet: 'steel', tab: 'fatigue' })).toMatchObject({ ok: true });
    expect(steelSheetsNav.take()).toBe('fatigue');
    expect(await run('open_sheet', { sheet: 'other', tab: 'fire' })).toMatchObject({ ok: true });
    expect(uiStore.proActiveTab).toBe('otherSheets');
    expect(otherSheets).toMatchObject({ open: true, tab: 'fire' });
    otherSheets.close();
    expect(await run('open_sheet', { sheet: 'concrete', tab: 'column' })).toMatchObject({ ok: true });
    expect(rcSheetsNav.take()).toBe('column');
    expect(await run('open_sheet', { sheet: 'other', tab: 'joints' })).toMatchObject({ ok: false, error: expect.stringContaining('timber') });
  });
});

type Bracket = 'a1' | 'a2' | 'a3' | 'b1' | 'b2';
const params = (node: number) => jointDesignStore.choicesFor(node).typology!.params as { plateT: number; weldLeg: number };
const choices = (n: Record<Bracket, number>) => Object.fromEntries(Object.entries(n).map(([k, node]) => [k, JSON.stringify(jointDesignStore.choicesFor(node).typology ?? null)])) as Record<Bracket, string>;

/**
 * Five steel brackets, a 4 m beam off the top of a 3 m post: a1, a2 and a3 of one pair of sections, b1 and b2 of another.
 * A ground strip that is not steel ties their feet into one structure, and makes no steel joint.
 * Their joints are proposed and then set by hand: a1 10 mm over the proposal, a3 30 mm over it or 4 mm under, b1 and b2 each its own.
 */
async function brackets(third: 'thicker' | 'thinner') {
  modelStore.clear(); historyStore.clear(); modelStore.setResultScopes(null); resultsStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  const steel = modelStore.addMaterial({ name: 'S235', e: 200000, nu: 0.3, rho: 78.5, fy: 250, fu: 400 } as never);
  const section = (family: 'IPE' | 'HEB', name: string) => { const p = PROFILE_FAMILIES[family].find((x) => x.name === name)!; return modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never); };
  const A = { post: section('HEB', 'HEB 200'), beam: section('IPE', 'IPE 300'), load: -10 }, B = { post: section('HEB', 'HEB 300'), beam: section('IPE', 'IPE 400'), load: -25 };
  const dead = modelStore.model.loadCases[0]!.id, bases: number[] = [];
  const ground = modelStore.addMaterial({ name: 'H-25', e: 25000, nu: 0.2, rho: 25 } as never), strip = modelStore.addSection({ name: 'R 30x30', a: 0.09, iz: 6.75e-4, iy: 6.75e-4, j: 1.14e-3, b: 0.3, h: 0.3, shape: 'rect' } as never);
  const [a1, a2, a3, b1, b2] = [A, A, A, B, B].map((g, k) => {
    const base = modelStore.addNode(0, k * 6, 0), top = modelStore.addNode(0, k * 6, 3), tip = modelStore.addNode(4, k * 6, 3);
    bases.push(base);
    const post = modelStore.addElement(base, top, 'frame'), beam = modelStore.addElement(top, tip, 'frame');
    modelStore.updateElementSection(post, g.post); modelStore.updateElementSection(beam, g.beam);
    for (const id of [post, beam]) modelStore.updateElementMaterial(id, steel);
    modelStore.addSupport(base, 'fixed3d');
    modelStore.addNodalLoad3D(tip, 0, 0, g.load, 0, 0, 0, dead);
    return top;
  }) as [number, number, number, number, number];
  bases.slice(1).forEach((base, k) => { const tie = modelStore.addElement(bases[k]!, base, 'frame'); modelStore.updateElementSection(tie, strip); modelStore.updateElementMaterial(tie, ground); });
  modelStore.addCombination('1.0D', [{ caseId: dead, factor: 1 }]);
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  resultsStore.activeView = 'single';
  historyStore.clear();
  expect(await run('design_joints')).toMatchObject({ ok: true, data: { joints: 5, proposed: 5 } });
  const proposed = params(a2).plateT, hand = proposed + 10, outside = third === 'thicker' ? proposed + 30 : proposed - 4;
  const byHand = (node: number, set: Partial<{ plateT: number; weldLeg: number }>) => { const was = jointDesignStore.choicesFor(node).typology!; jointDesignStore.set(node, { typology: { ...was, params: { ...was.params, ...set } } }); };
  byHand(a1, { plateT: hand }); byHand(a3, { plateT: outside }); byHand(b1, { plateT: 16, weldLeg: 9 }); byHand(b2, { plateT: 30, weldLeg: 6 });
  return { nodes: { a1, a2, a3, b1, b2 }, proposed, hand, outside };
}

describe('the joints design_joints reads and writes when it is given nodes', () => {
  it.each(['thicker', 'thinner'] as const)('making alike the joints of two nodes leaves a %s one alike outside them, and every other, as it was', async (third) => {
    const { nodes: n, hand } = await brackets(third), before = choices(n), undo = steps();
    expect(await run('design_joints', { nodes: [n.a1, n.a2], equalize: true })).toMatchObject({ ok: true, data: { proposed: 0, made_alike: 1, replaced: 1, replacedNodes: [n.a2] } });
    expect([params(n.a1).plateT, params(n.a2).plateT]).toEqual([hand, hand]);
    const after = choices(n);
    expect({ ...after, a2: before.a2 }).toEqual(before);
    expect(steps()).toBe(undo);
    const saved = serializeProject();
    modelStore.clear();
    expect(deserializeProject(saved)).toBe(true);
    expect(choices(n)).toEqual(after);
  });

  it('sizing again and making alike the joints of two nodes replaces the hand choice among them only', async () => {
    const { nodes: n, proposed } = await brackets('thicker'), before = choices(n);
    expect(await run('design_joints', { nodes: [n.a1, n.a2], again: true, equalize: true })).toMatchObject({ ok: true, data: { proposed: 2, made_alike: 1, replaced: 1, replacedNodes: [n.a1] } });
    expect([params(n.a1), params(n.a2)]).toEqual([{ ...params(n.a2), plateT: proposed }, params(n.a2)]);
    expect({ ...choices(n), a1: before.a1 }).toEqual(before);
  });

  it('one joint of a kind among the nodes has none to be made alike with', async () => {
    const { nodes: n } = await brackets('thicker'), before = choices(n);
    expect(await run('design_joints', { nodes: [n.a1, n.b1], equalize: true })).toMatchObject({ ok: true, data: { proposed: 0, made_alike: 0 } });
    expect(equalizeJointPlates([n.a2])).toBe(0);
    expect(choices(n)).toEqual(before);
    expect(equalizeJointPlates([n.b1, n.b2])).toBe(1);
    expect([params(n.b1), params(n.b2)]).toMatchObject([{ plateT: 30, weldLeg: 9 }, { plateT: 30, weldLeg: 9 }]);
    expect({ ...choices(n), b1: before.b1, b2: before.b2 }).toEqual(before);
  });

  it('an empty list of nodes, or a node where no steel joint is, changes no joint and says so', async () => {
    const { nodes: n } = await brackets('thicker'), before = choices(n);
    expect(await run('design_joints', { nodes: [], equalize: true })).toMatchObject({ ok: false, error: expect.stringContaining('nodes is empty') });
    expect(await run('design_joints', { nodes: [] })).toMatchObject({ ok: false, error: expect.stringContaining('nodes is empty') });
    expect(await run('design_joints', { nodes: [], again: true })).toMatchObject({ ok: false, error: expect.stringContaining('name the nodes') });
    expect(await run('design_joints', { nodes: [n.a1, 9999], again: true, equalize: true })).toMatchObject({ ok: false, error: expect.stringContaining('no steel joint at node 9999') });
    expect(await run('design_joints', { nodes: [9999], equalize: true })).toMatchObject({ ok: false, error: expect.stringContaining('no steel joint at node 9999') });
    expect(choices(n)).toEqual(before);
  });

  it('with no nodes it makes every joint alike, as the panel\'s button does', async () => {
    const { nodes: n, outside } = await brackets('thicker');
    expect(await run('design_joints', { equalize: true })).toMatchObject({ ok: true, data: { made_alike: 2, replaced: 4, replacedNodes: [n.a1, n.a2, n.b1, n.b2] } });
    const byCommand = [n.a1, n.a2, n.a3, n.b1, n.b2].map(params);
    expect(byCommand.map((p) => p.plateT)).toEqual([outside, outside, outside, 30, 30]);
    expect(byCommand.slice(3).map((p) => p.weldLeg)).toEqual([9, 9]);
    const { nodes: m } = await brackets('thicker');
    expect(equalizeJointPlates()).toBe(2);
    expect([m.a1, m.a2, m.a3, m.b1, m.b2].map(params)).toEqual(byCommand);
  });
});

describe('what the assistant is told of the sheets', () => {
  it.each(['stabileo.com', 'staging.stabileo.com'])('on %s every number says its unit or what it is', (hostname) => {
    vi.stubGlobal('location', { hostname });
    const blank = commandDocs().flatMap((c) => Object.entries(c.takes ?? {}).filter(([, k]) => /: [,}]/.test(k.doc) || k.doc === '').map(([name]) => `${c.id}.${name}`));
    expect(blank).toEqual([]);
  });

  it('on stabileo.com it is told what the site does not have, and on staging and in Basic it is not', () => {
    vi.stubGlobal('location', { hostname: 'stabileo.com' });
    expect(appToolPrompt(commandDocs())).toContain('This site has no Design stage');
    uiStore.analysisMode = '3d';
    expect(appToolPrompt(commandDocs())).not.toContain('Design stage');
    uiStore.analysisMode = 'pro';
    vi.stubGlobal('location', { hostname: 'staging.stabileo.com' });
    expect(appToolPrompt(commandDocs())).not.toContain('This site has no Design stage');
  });

  it('the steel reading says the sheets are in testing, as the concrete and the other ones do', async () => {
    portal();
    const read = await run('check_steel');
    expect(read).toMatchObject({ ok: true });
    expect((read.data as { testing: string }).testing).toMatch(/testing|prueba/i);
  });
});
