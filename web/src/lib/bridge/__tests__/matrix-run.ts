/**
 * The bridge mode end to end on one spec, as the panel runs it: written to the model, analysed,
 * checked, reinforced, scheduled and exported; every number finite, every bar a stock piece, every
 * word the step shows in the dictionaries. The matrix tests run it over the codes and the decks.
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, uiStore } from '../../store';
import { initSolver } from '../../engine/wasm-solver';
import { applyBridge } from '../apply';
import { analyzeBridge } from '../analysis';
import { checkGirders } from '../checks';
import { checkDeckLines } from '../checks-deck';
import { evenLanes, fitStrands, refitTendons, setPlanVertices, specIssues, fitStraightPlan, totalLength, defaultBridgeSpec, setDeckType, type BridgeCode, type BridgeSpec, type DeckType } from '../spec';
import { bridgeRebar, rebarSchedule } from '../rebar';
import { fabricationIssue } from '../../rc-sheets/schedule/exports';
import { prestressReportHtml, prestressSheets } from '../../prestressed/outputs';
import en from '../../i18n/locales/en';
import es from '../../i18n/locales/es';

const NAMES = { DC1: 'a', DC2: 'b', DC3: 'c', DW: 'd', PS: 'e', PSLT: 'f', TU: 'g', BR: 'h' };

const length = (id: number) => {
  const e = modelStore.elements.get(id)!, a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
  return Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
};

/** A spec of `code` and `type` with `spans`, changed by `edit`, its plan, profile and tendons following the spans as the panel's do. */
export function specOf(code: BridgeCode, type: DeckType, spans: number[], edit: (s: BridgeSpec) => void = () => {}): BridgeSpec {
  const s = defaultBridgeSpec();
  s.code = code;
  if (type !== 'girders') setDeckType(s, type);
  const proto = s.supports[1]!;
  s.spans = [...spans];
  s.supports = spans.length === 1 ? [s.supports[0]!, s.supports[2]!] : [s.supports[0]!, ...spans.slice(1).map(() => structuredClone(proto)), s.supports[2]!];
  fitStraightPlan(s);
  s.alignment.profile[s.alignment.profile.length - 1]!.s = totalLength(s);
  refitTendons(s);
  edit(s);
  return s;
}

const finite = (v: number | null | undefined, what: string) => { if (v !== null && v !== undefined) expect(Number.isNaN(v), what).toBe(false); };
const has = (key: string) => { expect(en[key], `en ${key}`).toBeTruthy(); expect(es[key], `es ${key}`).toBeTruthy(); };

export async function runBridge(spec: BridgeSpec) {
  expect(specIssues(spec)).toEqual([]);
  const map = applyBridge(spec, NAMES, 'Bridge');
  const results = await analyzeBridge(spec, map);
  for (const l of results.lines) for (const st of l.stations) for (const [r, e] of Object.entries(st.ll)) { finite(e?.max, `ll ${r}`); finite(e?.min, `ll ${r}`); }
  for (const b of results.bearings) { finite(b.dead, 'bearing dead'); finite(b.ll.max, 'bearing ll'); finite(b.tu.move, 'bearing tu'); }
  const checks = spec.deck.type === 'girders' ? checkGirders(spec, results) : checkDeckLines(spec, results);
  expect(checks.length).toBeGreaterThan(0);
  for (const c of checks) {
    expect(c.code).toBe(spec.code);
    for (const r of c.rows) { finite(r.demand, r.key); finite(r.capacity, r.key); finite(r.ratio, r.key); has(`bridge.check.${r.key}`); }
    for (const st of c.stations) { finite(st.mu.pos, 'mu'); finite(st.mr.pos, 'mr'); finite(st.vu, 'vu'); finite(st.vr, 'vr'); }
  }
  const rb = bridgeRebar({ spec, map, results, checks, memberLength: length, memberEnds: (id) => { const e = modelStore.elements.get(id); return e ? [e.nodeI, e.nodeJ] : null; } });
  expect(rb.elements.length).toBeGreaterThan(0);
  for (const e of rb.elements) {
    for (const c of e.checks) { finite(c.demand, `${e.key} ${c.key}`); finite(c.ratio, `${e.key} ${c.key}`); has(`bridge.rebar.check.${c.key}`); }
    for (const b of e.bars) {
      expect(Number.isInteger(b.count) && b.count >= 0, `${e.key} ${b.role} count ${b.count}`).toBe(true);
      for (const p of b.shape.pts) { expect(Number.isFinite(p[0]) && Number.isFinite(p[1]), `${e.key} ${b.role}`).toBe(true); }
      has(`bridge.rebar.bar.${b.role}`);
    }
    for (const n of e.notes) has(n);
  }
  const schedule = rebarSchedule(rb, (e) => ({ name: e.key, level: '' }), spec.code);
  expect(schedule.total.kg).toBeGreaterThan(0);
  expect(fabricationIssue(schedule)).toBeNull();
  expect(schedule.rows.every((row) => row.unitLength <= 12 + 1e-9)).toBe(true);
  const tr = (k: string, p?: Record<string, string | number>) => (p ? `${k}${JSON.stringify(p)}` : k);
  const out = { members: checks.map((c, i) => ({ name: `M${i}`, from: 'bridge' as const, code: spec.code, check: c })), bridge: { spec, results } };
  const html = prestressReportHtml(out, tr, 'Bridge', () => '').join('');
  expect(html).not.toContain('NaN');
  expect(prestressSheets(out, tr).length).toBeGreaterThan(0);
  return { results, checks, rb, schedule };
}

/** Every kind of bridge the mode builds, under `code`: each deck, with and without tendons, simple and continuous, every bearing, skew, curves, sidewalks and striped lanes. */
export function bridgeMatrix(code: BridgeCode): void {
  describe(`bridge mode under ${code}, end to end`, () => {
    beforeAll(async () => { await initSolver(); });
    beforeEach(() => { historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.clear(); });
    const cases: Array<[string, () => BridgeSpec]> = [
      ['girders over two continuous spans', () => specOf(code, 'girders', [30, 30])],
      ['one skewed girder span on elastomeric bearings', () => specOf(code, 'girders', [25], (s) => { for (const x of s.supports) { x.bearing = 'elastomeric'; x.skew = 20; } })],
      ['three simple girder spans on single-column piers', () => specOf(code, 'girders', [24, 30, 24], (s) => {
        s.supports.forEach((x, k) => { x.continuous = false; x.pier.columns = 1; x.bearing = k === 0 ? 'fixed' : 'elastomeric'; });
      })],
      ['girders with sidewalks and striped lanes', () => specOf(code, 'girders', [28, 28], (s) => { s.deck.width = 13; s.deck.sidewalkLeft = 1.2; s.deck.sidewalkRight = 1.2; s.deck.lanes = evenLanes(s.deck); })],
      ['a deeper catalogue girder', () => specOf(code, 'girders', [35, 35], (s) => { s.deck.girderType = 'AASHTO VI'; fitStrands(s); })],
      ['girders on a curve', () => specOf(code, 'girders', [30, 30], (s) => { setPlanVertices(s, [{ x: 0, y: 0, r: 0 }, { x: 30, y: 0, r: 600 }, { x: 59.8, y: 3, r: 0 }]); })],
      ['a post-tensioned box', () => specOf(code, 'box', [40, 40], (s) => { s.tendons.count = 12; })],
      ['a reinforced box over one span', () => specOf(code, 'box', [20], (s) => { s.supports[0]!.bearing = 'fixed'; })],
      ['a post-tensioned slab', () => specOf(code, 'slab', [16, 16], (s) => { s.deck.slab = 0.8; s.tendons.count = 20; refitTendons(s); })],
      ['a reinforced slab over one span', () => specOf(code, 'slab', [10], (s) => { s.supports[0]!.bearing = 'fixed'; s.deck.slab = 0.6; s.design.slabSteelBottom = 60; })],
    ];
    for (const [name, make] of cases) it(name, async () => { await runBridge(make()); }, 120000);
  });
}
