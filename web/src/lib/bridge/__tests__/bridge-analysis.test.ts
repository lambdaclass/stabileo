import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store';
import { initSolver } from '../../engine/wasm-solver';
import { applyBridge, bridgeData, BRIDGE_GROUP_KIND } from '../apply';
import { analyzeBridge } from '../analysis';
import { checkGirders, nominalShear } from '../checks';
import { prestressReportHtml, prestressSheets } from '../../prestressed/outputs';
import { CONCRETE_ALPHA, LIVE_LOAD, brakingPerLane, concreteModulus, reinforcedWeight } from '../codes';
import { boxProps } from '../girders';
import { defaultBridgeSpec, fitStrands, girderDims, girderProps, specIssues, type BridgeSpec } from '../spec';
import { checkDeckLines } from '../checks-deck';
import { bridgeUi } from '../../store/bridge.svelte';
import { selfWeightScope } from '../../engine/self-weight';

const NAMES = { DC1: 'DC girders', DC2: 'DC slab', DC3: 'DC barriers', DW: 'DW', PS: 'PS', PSLT: 'PS long term', TU: 'TU', BR: 'BR' };

beforeAll(async () => { await initSolver(); });
beforeEach(() => { historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.clear(); });

describe('a bridge in the model', () => {
  it('carries the girders and the wet slab on the girders alone, and the rest on the composite deck', async () => {
    const spec = defaultBridgeSpec();
    const map = applyBridge(spec, NAMES, 'Bridge');
    const r = await analyzeBridge(spec, map);
    const w = reinforcedWeight(spec.deck.fcGirder) * girderProps(spec.deck).a, L = 30 - 0.25;
    for (const line of r.lines) {
      const mid = line.stations.find((s) => s.span === 0 && Math.abs(s.x - 0.5) < 1e-9)!;
      expect(mid.dead.DC1.m).toBeCloseTo((w * L * L) / 8, 3);
      expect(mid.dead.DC1.sd).toBeCloseTo(0, 9);
      expect(Math.abs(mid.dead.DC3.sd!)).toBeGreaterThan(0);
    }
    const reaction = (k: 'DC3' | 'DW') => r.bearings.reduce((n, b) => n + (k === 'DW' ? b.dw : 0), 0);
    expect(reaction('DW')).toBeCloseTo(22 * spec.loads.wearing * 10.1 * 60, 3);
    expect(r.lanes).toBe(2);
    const g0 = r.lines[0]!, d0 = g0.deflections.find((d) => d.span === 0)!;
    const gp = girderProps(spec.deck), gd = girderDims(spec.deck);
    const trib = spec.deck.width / 2 - Math.abs(2 * spec.deck.girderSpacing) + spec.deck.girderSpacing / 2;
    const wSlab = reinforcedWeight(spec.deck.fcDeck) * (spec.deck.slab * trib + spec.deck.haunch * gd.bt);
    const EI = concreteModulus(spec.deck.fcGirder) * 1000 * gp.ix;
    const diaphragm = (reinforcedWeight(spec.deck.fcDeck) * spec.deck.diaphragmThickness * 0.8 * gp.h * (spec.deck.girderSpacing - gp.bw)) / 2;
    expect(d0.dead.DC2!).toBeCloseTo((5 * wSlab * d0.length ** 4) / (384 * EI) + (diaphragm * d0.length ** 3) / (48 * EI), 4);
    expect(d0.live).toBeGreaterThan(0);
    expect(d0.live).toBeLessThan(d0.length / 800);
    const mid = r.lines[0]!.stations.find((s) => s.span === 0 && Math.abs(s.x - 0.4) < 1e-9)!;
    expect(mid.ll.m!.max).toBeGreaterThan(1500);
    const pier = r.lines[0]!.stations.find((s) => s.span === 0 && s.x === 1)!;
    expect(pier.ll.m!.min).toBeLessThan(-1500);
  });

  it('passes every CIRSOC 802 check with the girders it starts with', async () => {
    const spec = defaultBridgeSpec();
    const r = await analyzeBridge(spec, applyBridge(spec, NAMES, 'Bridge'));
    const checks = checkGirders(spec, r);
    expect(checks).toHaveLength(10);
    for (const c of checks) for (const row of c.rows) expect(row.ratio, `${row.key} girder ${c.line} span ${c.span}`).toBeLessThanOrEqual(1 + 1e-9);
    expect(checks[0]!.camber!.erection).toBeGreaterThan(0);
    const bt = girderDims(spec.deck).bt, av = (2 * Math.PI * 0.012 ** 2) / 4;
    for (const c of checks) {
      for (const key of ['interfaceShear', 'longSteel', 'minStirrups', 'stirrupSpacing', 'liveDeflection']) expect(c.rows.map((r) => r.key)).toContain(key);
      expect(c.camber!.final).toBeLessThan(c.camber!.erection);
      expect(c.rows.find((r) => r.key === 'interfaceShear')!.capacity).toBeCloseTo(0.9 * Math.min(1.9 * bt + (av * 420) / 0.2, 0.3 * 30 * bt, 12.4 * bt) * 1000, 6);
      expect(c.rows.find((r) => r.key === 'minStirrups')!.demand).toBeCloseTo(((0.083 * Math.sqrt(45) * girderProps(spec.deck).bw * 0.2) / 420) * 1e6, 6);
    }
    const tr = (k: string, p?: Record<string, string | number>) => (p ? `${k}${JSON.stringify(p)}` : k);
    const out = { members: checks.map((c, i) => ({ name: `G${i}`, from: 'bridge' as const, code: spec.code, check: c })), bridge: { spec, results: r } };
    const figures: string[] = [];
    const html = prestressReportHtml(out, tr, 'Prestress', (url, caption) => { figures.push(caption); return `<img src="${url}">`; }).join('');
    expect(html.match(/<h3>/g)).toHaveLength(10 + 3);
    expect(html).toContain('CIRSOC 802 5.8.3.4');
    expect(html).toContain('bridge.check.serviceTension');
    expect(html).not.toMatch(/<script/);
    expect(figures).toHaveLength(10 * 5);
    expect(figures.filter((f) => f.startsWith('G0:'))).toHaveLength(5);
    const sheets = prestressSheets(out, tr);
    expect(sheets.map((x) => x.name)).toEqual(['Prestressed members', 'Prestress losses', 'Prestress checks', 'Prestress stations', 'Bridge bearings', 'Bridge live load']);
    expect(sheets[3]!.rows.length - 1).toBe(checks.reduce((k, c) => k + c.stations.length, 0));
    expect(sheets[4]!.rows.length - 1).toBe(r.bearings.length);
    expect(sheets[4]!.rows[1]![2]).toBeCloseTo(r.bearings[0]!.dead, 1);
    for (const c of checks) {
      expect(c.rating!.inventory, `girder ${c.line} span ${c.span}`).toBeGreaterThanOrEqual(1);
      expect(c.rating!.operating).toBeCloseTo((c.rating!.inventory * 1.75) / 1.35, 9);
    }
  });

  it('takes braking at the fixed pier and lets the free abutments move with the temperature', async () => {
    const spec = defaultBridgeSpec();
    const r = await analyzeBridge(spec, applyBridge(spec, NAMES, 'Bridge'));
    const braking = brakingPerLane(LIVE_LOAD.cirsoc801, 60) * 2 * 1.0;
    const atPier = r.bearings.filter((b) => b.support === 1).reduce((n, b) => n + b.br.h, 0);
    expect(atPier / braking).toBeCloseTo(1, 2);
    expect(r.bearings.filter((b) => b.support !== 1).every((b) => b.br.h < 1e-6)).toBe(true);
    const abutment = r.bearings.find((b) => b.support === 2)!;
    expect(abutment.tu.move / (CONCRETE_ALPHA * 30)).toBeGreaterThan(0.95);
    expect(abutment.tu.move / (CONCRETE_ALPHA * 30)).toBeLessThan(1.1);
  });

  it('lets a guided bearing slide along the bridge and refuses a bridge nothing holds lengthwise', async () => {
    const spec = defaultBridgeSpec();
    spec.supports[0]!.bearing = 'guided';
    const r = await analyzeBridge(spec, applyBridge(spec, NAMES, 'Bridge'));
    expect(r.bearings.filter((b) => b.support === 0).every((b) => b.br.along < 1)).toBe(true);
    expect(r.bearings.filter((b) => b.support === 1).reduce((n, b) => n + b.br.along, 0)).toBeGreaterThan(100);
    spec.supports.forEach((s) => (s.bearing = 'guided'));
    expect(specIssues(spec).map((i) => i.key)).toContain('noFixedBearing');
  });

  it('asks every unit that stands on its own for a bearing that holds it lengthwise', () => {
    const spec = defaultBridgeSpec();
    spec.supports.forEach((sp) => (sp.bearing = 'free'));
    spec.supports[0]!.bearing = 'fixed';
    expect(specIssues(spec).filter((i) => i.key === 'noFixedBearing').map((i) => i.params?.n)).toEqual([2]);
    spec.deck.type = 'slab';
    expect(specIssues(spec).some((i) => i.key === 'noFixedBearing')).toBe(false);
    spec.supports[1]!.continuous = false;
    expect(specIssues(spec).filter((i) => i.key === 'noFixedBearing').map((i) => i.params?.n)).toEqual([2]);
  });

  it('refuses stirrups without spacing, a box whose webs close its cell, and profile points out of order', () => {
    const spec = defaultBridgeSpec();
    spec.design.stirrupSpacing = 0;
    spec.deck.type = 'box';
    spec.deck.box.tWeb = 3.2;
    spec.alignment.profile.splice(1, 0, { s: 0, z: 1, curve: 0 });
    expect(specIssues(spec).map((i) => i.key)).toEqual(expect.arrayContaining(['stirrups', 'boxShape', 'profileOrder']));
  });

  it('rates continuous girders on their negative flexure too', async () => {
    const spec = defaultBridgeSpec();
    spec.design.deckSteelNeg = 4;
    const checks = checkGirders(spec, await analyzeBridge(spec, applyBridge(spec, NAMES, 'Bridge')));
    const worst = checks.map((c) => c.rating!).reduce((a, b) => (b.inventory < a.inventory ? b : a));
    expect(worst.inventory).toBeLessThan(1);
    expect(worst.governs).toBe('flexure');
    expect(Math.abs(worst.s - 30)).toBeLessThan(3);
  });

  it('keeps the strands inside a smaller girder', () => {
    const spec = defaultBridgeSpec();
    spec.deck.girderType = 'AASHTO II';
    fitStrands(spec);
    expect(specIssues(spec)).toEqual([]);
  });

  it('replaces what it wrote when applied again, keeps hand-drawn members, and undoes in one step', () => {
    const spec = defaultBridgeSpec();
    const n0 = modelStore.nodes.size;
    applyBridge(spec, NAMES, 'Bridge');
    const deckNode = bridgeData()!.map.deck[0]!.nodes[2]!;
    modelStore.addElement(modelStore.addNode(-5, 3, 0), deckNode);
    const on = () => modelStore.loads.filter((l) => (l.data as { nodeId?: number }).nodeId === deckNode).length;
    const loads = modelStore.loads.length, onNode = on();
    applyBridge(spec, NAMES, 'Bridge');
    expect(on()).toBe(onNode);
    expect(modelStore.loads.length).toBe(loads);
    const first = { elements: modelStore.elements.size, cases: modelStore.model.loadCases.length, sections: modelStore.sections.size };
    const a = modelStore.addNode(500, 0, 0), b = modelStore.addNode(505, 0, 0);
    const own = modelStore.addElement(a, b);
    spec.perSpan = 8;
    applyBridge(spec, NAMES, 'Bridge');
    expect(modelStore.elements.has(own)).toBe(true);
    expect(modelStore.model.loadCases.length).toBe(first.cases);
    expect(modelStore.sections.size).toBe(first.sections);
    expect(modelStore.elements.size).toBeLessThan(first.elements);
    expect([...modelStore.model.groups.values()].filter((g) => g.kind === BRIDGE_GROUP_KIND)).toHaveLength(1);
    expect(bridgeData()!.spec.perSpan).toBe(8);
    historyStore.undo();
    expect(bridgeData()!.spec.perSpan).toBe(10);
    expect(modelStore.elements.size).toBe(first.elements + 1);
    void n0;
  });

  it('keeps a hand-drawn member on a bridge node connected, solves the bridge alone, and leaves other members their self-weight', async () => {
    const spec = defaultBridgeSpec();
    const map = applyBridge(spec, NAMES, 'Bridge');
    const deckNode = map.deck[0]!.nodes[0]!;
    const p = modelStore.nodes.get(deckNode)!;
    const far = modelStore.addNode(p.x - 5, p.y, p.z ?? 0);
    const ramp = modelStore.addElement(far, deckNode);
    const loose = modelStore.addElement(modelStore.addNode(500, 0, 0), modelStore.addNode(505, 0, 0));
    const dead = modelStore.addLoadCase('Self-weight', 'D');
    modelStore.setAnalysis({ selfWeight: [{ caseId: dead, direction: 'Z', factor: -1 }] });
    applyBridge(spec, NAMES, 'Bridge');
    const e = modelStore.elements.get(ramp)!;
    expect(modelStore.nodes.get(e.nodeJ)).toBeDefined();
    expect(bridgeData()!.map.nodes).toContain(e.nodeJ);
    const bridgeId = [...modelStore.model.groups.values()].find((g) => g.kind === BRIDGE_GROUP_KIND)!.id;
    expect(modelStore.analysis!.selfWeight).toEqual([{ caseId: dead, direction: 'Z', factor: -1, exceptGroupId: bridgeId }]);
    const later = modelStore.addElement(modelStore.addNode(600, 0, 0), modelStore.addNode(606, 0, 0));
    const scope = selfWeightScope(modelStore.model, modelStore.analysis!.selfWeight![0]!);
    expect([...scope.members!].sort((a, b) => a - b)).toEqual([ramp, loose, later].sort((a, b) => a - b));
    const r = await analyzeBridge(spec, bridgeData()!.map);
    expect(r.lines.length).toBeGreaterThan(0);
    modelStore.removeGroup(bridgeId);
    expect(modelStore.analysis!.selfWeight).toEqual([{ caseId: dead, direction: 'Z', factor: -1 }]);
  });

  it('refuses to run over a node deleted by hand, says how much is missing, and runs once the bridge is written again', async () => {
    bridgeUi.reset();
    bridgeUi.apply();
    const node = bridgeData()!.map.deck[1]!.nodes[3]!;
    const attached = [...modelStore.elements.values()].filter((e) => e.nodeI === node || e.nodeJ === node).length;
    modelStore.deleteEntities({ nodes: [node] });
    await bridgeUi.run();
    expect(bridgeUi.missing).toEqual({ nodes: 1, elements: attached });
    expect(bridgeUi.results).toBeNull();
    await bridgeUi.rebuild();
    expect(bridgeUi.missing).toBeNull();
    expect(bridgeUi.error).toBeNull();
    expect(bridgeUi.checks.length).toBeGreaterThan(0);
  });

  it('solves a slab deck and a box girder on a curved, skewed axis', async () => {
    for (const type of ['slab', 'box'] as const) {
      modelStore.clear();
      const spec: BridgeSpec = defaultBridgeSpec();
      spec.deck.type = type;
      spec.deck.slab = type === 'slab' ? 0.8 : 0.2;
      spec.spans = [18, 22];
      spec.alignment.plan = [{ kind: 'arc', length: 40, radius: 300 }];
      spec.supports[0]!.skew = 15;
      const map = applyBridge(spec, NAMES, 'Bridge');
      const r = await analyzeBridge(spec, map);
      expect(r.lines.length, type).toBeGreaterThan(0);
      const all = r.lines.flatMap((l) => l.stations);
      expect(all.every((s) => Number.isFinite(s.dead.DC1.m!) && Number.isFinite(s.ll.m!.max)), type).toBe(true);
      const dc = r.bearings.reduce((n, b) => n + b.dead, 0);
      const weight = type === 'box' ? reinforcedWeight(30) * boxProps({ ...spec.deck.box, top: spec.deck.width }).a * 40 : reinforcedWeight(30) * 0.8 * 11 * 40;
      expect(dc / (weight + 2 * spec.loads.barrier * 40), type).toBeCloseTo(1, 1);
      if (type === 'box') for (const k of [0, 1, 2]) expect(r.bearings.filter((b) => b.support === k).flatMap((b) => b.members), `support ${k}`).toHaveLength(2);
      const checks = checkDeckLines(spec, r);
      expect(checks.length, type).toBe(r.lines.length);
      for (const c of checks) {
        expect(c.prestressed).toBe(false);
        expect(c.rows.map((x) => x.key)).toEqual(expect.arrayContaining(['flexure', 'flexureNeg', 'shear']));
        expect(c.rows.some((x) => x.key === 'stirrupSpacing'), type).toBe(type === 'box');
        expect(c.rows.every((x) => Number.isFinite(x.ratio) && x.capacity > 0)).toBe(true);
      }
    }
  });
});

describe('the nominal shear resistance of 5.8.3.3 with 5.8.3.4.3', () => {
  it('takes the lesser of Vci and Vcw, Vp inside Vcw only, plus Vs, within 0.25·f\'c·bv·dv', () => {
    expect(nominalShear(0.4, 0.6, 0.3, 45, 0.2, 1.2)).toBeCloseTo(0.7, 12);
    expect(nominalShear(0.8, 0.6, 0.3, 45, 0.2, 1.2)).toBeCloseTo(0.9, 12);
    expect(nominalShear(5, 5, 5, 45, 0.2, 1.2)).toBeCloseTo(0.25 * 45 * 0.2 * 1.2, 12);
  });
});
