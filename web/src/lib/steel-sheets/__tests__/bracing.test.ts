import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { resultsStore } from '../../store/results.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../data/steel-profiles';
import { buildSheet } from '../sheet';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { bracingWrites, everyPoints, flangeHolds, fromStart, openFlanges, pieceRuns, presetOf, presetPoints, readFlange } from '../bracing';
import { steelRuns, type SteelRun } from '../../engine/steel/flange-bracing';
import { reverseElementInModel } from '../../store/reverse-element';
import { segmentFields } from '../../model/edit/member-split';
import type { SteelSheetCode } from '../codes';
import type { Element } from '../../store/model.svelte';

const CODES: SteelSheetCode[] = ['cirsoc301-2018', 'aisc360-22', 'en1993-1-1'];

function solve(): boolean {
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') return false;
  resultsStore.setResults3D(r);
  return true;
}

/**
 * A fixed portal 12 m wide whose IPE 300 beam carries two purlins (IPE 120, pinned at their far
 * ends) at its thirds, under wind uplift: the beam hogs, and its bottom flange is the compressed one.
 */
function shed(purlin = 'IPE 120', bracing?: Element['bracing'], uplift = 12) {
  modelStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  historyStore.clear();
  const ipe = (name: string) => { const p = PROFILE_FAMILIES.IPE.find((x) => x.name === name)!; return modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never); };
  const beamSec = ipe('IPE 300'), purlinSec = ipe(purlin);
  const mid = modelStore.addMaterial({ name: 'S235', e: 200000, nu: 0.3, rho: 78.5, fy: 235, fu: 360 } as never);
  const n = [modelStore.addNode(0, 0, 0), modelStore.addNode(0, 0, 5), modelStore.addNode(4, 0, 5), modelStore.addNode(8, 0, 5), modelStore.addNode(12, 0, 5), modelStore.addNode(12, 0, 0)];
  const far = [modelStore.addNode(4, 6, 5), modelStore.addNode(8, 6, 5)];
  const cols = [modelStore.addElement(n[0]!, n[1]!, 'frame'), modelStore.addElement(n[5]!, n[4]!, 'frame')];
  const beam = [modelStore.addElement(n[1]!, n[2]!, 'frame'), modelStore.addElement(n[2]!, n[3]!, 'frame'), modelStore.addElement(n[3]!, n[4]!, 'frame')];
  const purlins = [modelStore.addElement(n[2]!, far[0]!, 'frame'), modelStore.addElement(n[3]!, far[1]!, 'frame')];
  for (const id of [...cols, ...beam]) { modelStore.updateElementSection(id, beamSec); modelStore.updateElementMaterial(id, mid); }
  for (const id of purlins) { modelStore.updateElementSection(id, purlinSec); modelStore.updateElementMaterial(id, mid); }
  modelStore.addSupport(n[0]!, 'fixed3d');
  modelStore.addSupport(n[5]!, 'fixed3d');
  for (const f of far) modelStore.addSupport(f, 'pinned3d');
  for (const id of beam) modelStore.addDistributedLoad3D(id, 0, 0, uplift, uplift);
  if (bracing) modelStore.setSteelBracing(new Map(beam.map((id) => [id, bracing])));
  return { beam, purlins };
}

const beamPiece = (code: SteelSheetCode) => buildSheet(code).pieces.find((p) => p.role === 'beam' && p.elementIds.length === 3)!;

describe('flange bracing on the steel sheet', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; steelSheets.clear(); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('makes the beam one piece past its purlins, held at them on both flanges until told otherwise', () => {
    const { beam } = shed();
    expect(solve()).toBe(true);
    const p = beamPiece('cirsoc301-2018');
    expect(p.elementIds).toEqual(beam);
    expect(p.length).toBeCloseTo(12, 9);
    expect(p.flanges.top).toEqual({ Lb: expect.closeTo(4, 9), source: 'deduced' });
    expect(p.flanges.bottom).toEqual({ Lb: expect.closeTo(4, 9), source: 'deduced' });
  });

  for (const code of CODES) {
    it(`${code}: a bottom flange free between the columns reads the uplift worse than one held at the purlins`, async () => {
      const { beam } = shed();
      solve();
      await steelSheets.setCode(code);
      await steelSheets.verify();
      const before = beamPiece(code);
      await steelSheets.setBracing(beam, { bottom: { kind: 'points', at: [] } });
      expect(steelSheets.outOfDate).toBe(false);
      const after = steelSheets.sheet!.pieces.find((p) => p.key === before.key)!;
      expect(after.flanges.bottom).toEqual({ Lb: expect.closeTo(12, 9), source: 'declared' });
      expect(after.ratio!).toBeGreaterThan(before.ratio! * 1.05);
      await steelSheets.setBracing(beam, { bottom: { kind: 'points', at: presetPoints(12, 3) } });
      expect(steelSheets.sheet!.pieces.find((p) => p.key === before.key)!.ratio!).toBeCloseTo(before.ratio!, 6);
    });
  }

  for (const code of CODES) {
    it(`${code}: stays nobody designed are one more thing that holds the beam back, and stating its holds clears it`, async () => {
      const { beam } = shed('IPE 120', undefined, 3);
      solve();
      await steelSheets.setCode(code);
      await steelSheets.verify();
      const deduced = beamPiece(code);
      await steelSheets.setBracing(beam, { bottom: { kind: 'stays' } });
      expect(beam.map((id) => modelStore.elements.get(id)!.bracing)).toEqual(beam.map(() => ({ bottom: 'stays' })));
      const held = steelSheets.sheet!.pieces.find((p) => p.key === deduced.key)!;
      expect(held.flanges.bottom).toEqual({ Lb: expect.closeTo(4, 9), source: 'assumed' });
      expect(held.ratio!).toBeCloseTo(deduced.ratio!, 6);
      const reasons = (p: typeof held) => p.members.map((m) => m.reasons.map((r) => r.key).sort());
      expect(reasons(held)).toEqual(reasons(deduced).map((r) => [...r, 'steelSheet.reason.assumedStays'].sort()));
      for (const m of held.members) expect(m.verdict).toBe('incomplete');
      await steelSheets.setBracing(beam, { bottom: { kind: 'points', at: presetPoints(12, 3) } });
      expect(reasons(steelSheets.sheet!.pieces.find((p) => p.key === deduced.key)!)).toEqual(reasons(deduced));
    });
  }

  it('one write for the piece is one undo step, and gives each element its own holds', async () => {
    const { beam } = shed();
    solve();
    const undo = historyStore.undoCount;
    await steelSheets.setBracing([beam[1]!], { top: { kind: 'continuous' } });
    expect(historyStore.undoCount).toBe(undo + 1);
    expect(beam.map((id) => modelStore.elements.get(id)!.bracing)).toEqual([undefined, { top: 'continuous' }, undefined]);
    await steelSheets.setBracing(beam, { bottom: { kind: 'points', at: [6] }, Ly: 12 });
    expect(beam.map((id) => modelStore.elements.get(id)!.bracing)).toEqual([
      { bottom: [0], Ly: 12 }, { top: 'continuous', bottom: [2], Ly: 12 }, { bottom: [4], Ly: 12 },
    ]);
    const run = pieceRuns(modelStore.model as never, beam)[0]!;
    expect(readFlange(run, (id) => modelStore.elements.get(id)?.bracing, 'bottom')).toEqual({ kind: 'points', at: [6] });
    await steelSheets.setBracing(beam, { bottom: { kind: 'joints' }, Ly: null });
    expect(beam.map((id) => modelStore.elements.get(id)!.bracing)).toEqual([undefined, { top: 'continuous' }, undefined]);
    expect(resultsStore.results3D).not.toBeNull();
    historyStore.undo();
    expect(modelStore.elements.get(beam[1]!)!.bracing).toEqual({ top: 'continuous', bottom: [2], Ly: 12 });
    expect(resultsStore.results3D).not.toBeNull();
  });
});

describe('a beam under purlins as heavy as itself', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; steelSheets.clear(); });
  afterEach(() => { uiStore.analysisMode = '3d'; });
  const now = (ids: readonly number[]) => pieceRuns(modelStore.model as never, ids).map((run) => {
    const spec = readFlange(run, (id) => modelStore.elements.get(id)?.bracing, 'bottom', openFlanges(modelStore.model as never, run));
    return [+run.total.toFixed(3), presetOf(run.total, spec)];
  });
  const choose = (ids: readonly number[]) => modelStore.setSteelBracing(bracingWrites(pieceRuns(modelStore.model as never, ids), (id) => modelStore.elements.get(id)?.bracing, { bottom: { kind: 'points', at: [] } }));

  it.each(CODES)('is the same piece as under light ones, and choosing what it shows changes nothing, %s', (code) => {
    const read = (purlin: string, twice = false) => {
      const { beam } = shed(purlin, { bottom: [], Lx: 12 });
      expect(solve()).toBe(true);
      if (twice) { expect(now(beam)).toEqual([[12, 'ends']]); choose(beam); expect(now(beam)).toEqual([[12, 'ends']]); }
      const p = buildSheet(code).pieces.find((x) => x.elementIds.includes(beam[1]!))!;
      return { ids: p.elementIds, ratio: p.ratio!, same: beam };
    };
    for (const twice of [false, true]) {
      const heavy = read('IPE 300', twice);
      expect(heavy.ids).toEqual(heavy.same);
      const light = read('IPE 270', twice);
      expect(Math.abs(heavy.ratio / light.ratio - 1)).toBeLessThan(0.05);
    }
  });

  it('shows no choice taken where the check reads the flange on past the piece, until one is', () => {
    const { beam } = shed('IPE 300', { bottom: [] });
    expect(now(beam)).toEqual([[4, null], [4, null], [4, null]]);
    choose([beam[1]!]);
    expect(now(beam)).toEqual([[4, 'ends'], [4, 'ends'], [4, 'ends']]);
  });
});

describe('flange holds as the piece states them', () => {
  const run: SteelRun = { ids: [1, 2], nodes: [10, 11, 12], reversed: [false, true], offsets: [0, 4], lengths: [4, 6], total: 10 };

  it('are written from each element start node and read back along the piece', () => {
    const holds = flangeHolds(run, { kind: 'points', at: [3, 5] });
    expect(holds).toEqual([[0, 3], [0, 5]]);
    const by = new Map(run.ids.map((id, i) => [id, { top: holds[i]! }]));
    expect(readFlange(run, (id) => by.get(id), 'top')).toEqual({ kind: 'points', at: [3, 5] });
    expect(flangeHolds(run, { kind: 'stays' })).toEqual(['stays', 'stays']);
    expect(readFlange(run, (id) => (id === 1 ? { top: 'stays' } : undefined), 'top')).toEqual({ kind: 'stays' });
    expect(presetOf(10, { kind: 'stays' })).toBeNull();
  });

  it('name the presets they match, and space points evenly', () => {
    expect(presetPoints(12, 'ends')).toEqual([]);
    expect(presetPoints(12, 4)).toEqual([3, 6, 9]);
    expect(presetOf(12, { kind: 'points', at: [4, 8] })).toBe(3);
    expect(presetOf(12, { kind: 'points', at: [5] })).toBeNull();
    expect(everyPoints(10, 3)).toEqual([3, 6, 9]);
    expect(everyPoints(9, 3)).toEqual([3, 6]);
  });

  it('keep what else the member states and clear the field once nothing is left', () => {
    const writes = bracingWrites([run], (id) => (id === 1 ? { Lx: 3, top: 'continuous' } : undefined), { top: { kind: 'joints' } });
    expect(writes.get(1)).toEqual({ Lx: 3 });
    expect(writes.get(2)).toBeUndefined();
  });

  it('start a piece at its lower end, then at its lesser x', () => {
    const nodes = new Map([[10, { x: 6, y: 0, z: 3 }], [11, { x: 3, y: 0, z: 3 }], [12, { x: 0, y: 0, z: 3 }]]);
    const back = fromStart(run, nodes as never);
    expect(back.nodes).toEqual([12, 11, 10]);
    expect(back.ids).toEqual([2, 1]);
    expect(back.reversed).toEqual([false, true]);
    expect(back.offsets).toEqual([0, 6]);
  });
});

describe('a member edited keeps its holds where they were', () => {
  const el = (bracing: Element['bracing']): Element => ({ id: 1, nodeI: 1, nodeJ: 2, type: 'frame', sectionId: 1, materialId: 1, bracing } as Element);

  it('reversed, measures them from its new start', () => {
    const model = { nodes: new Map([[1, { x: 0, y: 0, z: 0 }], [2, { x: 10, y: 0, z: 0 }]]), elements: new Map([[1, el({ top: [2, 7], bottom: 'continuous', Ly: 5 })]]), sections: new Map(), loads: [] };
    reverseElementInModel(model as never, 1, true);
    expect(model.elements.get(1)!.bracing).toEqual({ top: [3, 8], bottom: 'continuous', Ly: 5 });
    model.elements.set(1, el({ bottom: 'stays' }));
    reverseElementInModel(model as never, 1, true);
    expect(model.elements.get(1)!.bracing).toEqual({ bottom: 'stays' });
  });

  it('cut, gives each segment the holds on it from its own start', () => {
    const e = el({ top: [2, 7], bottom: [] });
    expect(segmentFields(e, 0, 2, 0, 0.5, 10).bracing).toEqual({ top: [2], bottom: [] });
    expect(segmentFields(e, 1, 2, 0.5, 1, 10).bracing).toEqual({ top: [2], bottom: [] });
  });

  it('the shed generator states the sheeting on its purlins, and nothing on its other members', async () => {
    const { generateShed } = await import('../../engine/generators/shed');
    const { emitModel, defaultProfileSpec } = await import('../../engine/generators/emit');
    const topology = generateShed({});
    const roles = ['chord', 'post', 'diagonal', 'rafter', 'column', 'beam', 'purlin', 'bracing'] as const;
    const json = emitModel(topology, { name: 'Nave', profiles: Object.fromEntries(roles.map((r) => [r, defaultProfileSpec(r === 'purlin' ? 'UPN 100' : 'IPE 200')])) as never }).json as { elements: Array<{ bracing?: unknown }> };
    const purlins = topology.members.filter((m) => m.role === 'purlin').length;
    expect(purlins).toBeGreaterThan(0);
    expect(json.elements.filter((e) => e.bracing).length).toBe(purlins);
    expect(topology.members.filter((m) => m.role === 'purlin').every((m) => JSON.stringify(m.bracing) === '{"top":"continuous"}')).toBe(true);
    expect([...topology.assumptions]).toContain('generator.assume.purlinTopFlangeHeld');
  });

  it('runs in the sheet follow the drawn model', () => {
    const { beam } = shed();
    expect([...new Set(steelRuns(modelStore.model as never, { piece: true }).values())].some((r) => r.ids.join() === beam.join())).toBe(true);
  });
});

describe('the slenderness data a member declares', () => {
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; steelSheets.clear(); });
  afterEach(() => { uiStore.analysisMode = '3d'; });

  it('go on the design channel: one undo step, the solve survives it and its undo, the bracing stays', async () => {
    const { beam, purlins } = shed();
    solve();
    await steelSheets.setBracing([beam[1]!], { top: { kind: 'continuous' } });
    const undo = historyStore.undoCount;
    modelStore.setSteelCheckData('steelSlenderness', new Map([[purlins[0]!, { sizedByTension: true }]]));
    expect(historyStore.undoCount).toBe(undo + 1);
    expect(modelStore.elements.get(purlins[0]!)!.steelSlenderness).toEqual({ sizedByTension: true });
    expect(resultsStore.results3D).not.toBeNull();
    modelStore.setSteelCheckData('steelSlenderness', new Map([[purlins[0]!, undefined]]));
    expect('steelSlenderness' in modelStore.elements.get(purlins[0]!)!).toBe(false);
    historyStore.undo();
    expect(modelStore.elements.get(purlins[0]!)!.steelSlenderness).toEqual({ sizedByTension: true });
    historyStore.undo();
    expect(modelStore.elements.get(purlins[0]!)!.steelSlenderness).toBeUndefined();
    expect(modelStore.elements.get(beam[1]!)!.bracing).toEqual({ top: 'continuous' });
    expect(resultsStore.results3D).not.toBeNull();
  });
});
