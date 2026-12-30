import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore, resultsStore } from '..';
import { ensurePhysicalModel } from '../plates-from-shells';
import { preparePlatesForAnalysis } from '../physical-plates';
import { meshBeforeAnalysis } from '../mesh-policy.svelte';
import { syncDefinedLoadsForAnalysis } from '../defined-loads';
import { publishCombinations3D } from '../active-results';
import { recognizePhysicalElements } from '../physical';
import { buildSheetRows, redesignerOf, setSheetCode } from '../rc-sheets.svelte';
import { alternatives, noArrangement, resizeHints } from '../rc-sheets-resize';
import { incompleteRows, unverifiedRows, verifiedRows } from '../rc-sheets-verified';
import { sheetsSchedule } from '../rc-sheets-schedule';
import { galleryExample } from '../../data/__tests__/gallery-examples';
import type { Serviceable } from '../../rc-sheets/deflection';
import type { SlabFace } from '../../rc-sheets/slab-row';
import { woodArmer } from '../../engine/wood-armer';
import { DEFLECTION_ROOF_SERVICE } from '../../rc-sheets/missing-input';
import { localizeCriterion } from '../../rc-sheets/criteria';

beforeAll(async () => { await wasmSolver.initSolver(); });

async function solveSevenStorey(roof = true): Promise<void> {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  await galleryExample('pro-edificio-7p').load();
  if (!roof) for (const c of modelStore.model.loadCases.filter((x) => x.type === 'Lr')) modelStore.removeLoadCase(c.id);
  ensurePhysicalModel();
  meshBeforeAnalysis.value = true;
  preparePlatesForAnalysis();
  syncDefinedLoadsForAnalysis(); recognizePhysicalElements();
  resultsStore.setResults3D(modelStore.solve3D(false, false, true) as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
}

const peak = (field: Record<string, readonly [number, number, number]>, f: SlabFace) => Math.max(0, ...Object.values(field).map(([mx, my, mxy]) => woodArmer(mx, my, mxy)[f]));

const BALCONIES = ['L4', 'L11', 'L18', 'L25', 'L32', 'L39', 'L46'];
const NO_SERVICE = { 'cirsoc201-2025': DEFLECTION_ROOF_SERVICE, 'aci318-19': DEFLECTION_ROOF_SERVICE, 'ts500-2000': DEFLECTION_ROOF_SERVICE } as const;

describe('the seven-storey balconies', () => {
  it('carry each load group\'s moments at every element, whose peak on the strip face is the moment the deflection reads', async () => {
    await solveSevenStorey(false);
    setSheetCode('en1992-1-1');
    const rows = buildSheetRows().slab;
    const held = rows.filter((r) => { const sv = (r.demand as Serviceable).service; return !!sv && !sv.unsolved && sv.strip?.reference !== 'root'; });
    expect(held.length).toBeGreaterThan(0);
    for (const r of held) for (const sv of (r.demand as Serviceable).service!.alternatives ?? [(r.demand as Serviceable).service!]) {
      expect(sv.faces, r.name).toBeDefined();
      for (const k of ['dead', 'live', 'roof'] as const) expect(peak(sv.faces![k], sv.strip!.face), `${r.name} ${k}`).toBe(sv[k].m);
    }
    expect(held.some((r) => peak((r.demand as Serviceable).service!.faces!.dead, 'topX') > 0 || peak((r.demand as Serviceable).service!.faces!.dead, 'topY') > 0)).toBe(true);
  }, 300000);

  it('leave a slab without a service state, so its crack check has nothing to read, where the dead case lacks one of its shells\' forces', async () => {
    await solveSevenStorey(false);
    setSheetCode('en1992-1-1');
    const serviced = (r: { demand: unknown }) => { const sv = (r.demand as Serviceable).service; return !!sv && !sv.unsolved; };
    const before = buildSheetRows().slab.filter((r) => serviced(r) && (r.demand as Serviceable).service!.strip?.reference !== 'root');
    expect(before.length).toBeGreaterThan(1);
    const target = before[0]!, other = before[1]!;
    const dropped = Number(target.demand.memberKeys!.find((k) => k.startsWith('q'))!.slice(1));
    const deadCases = modelStore.model.loadCases.filter((c) => c.type === 'D');
    expect(deadCases.length).toBe(1);
    const dead = deadCases[0]!.id;
    const real = resultsStore.perCase3D;
    const cut = new Map(real);
    expect(real.get(dead)!.quadStresses!.some((q) => q.elementId === dropped)).toBe(true);
    cut.set(dead, { ...real.get(dead)!, quadStresses: real.get(dead)!.quadStresses!.filter((q) => q.elementId !== dropped) });
    const combos = new Map(resultsStore.perCombo3D);
    const spies = [vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => cut), vi.spyOn(resultsStore, 'perCombo3D', 'get').mockImplementation(() => combos)];
    try {
      const rows = buildSheetRows().slab;
      const t = rows.find((r) => r.key === target.key)!, o = rows.find((r) => r.key === other.key)!;
      expect((t.demand as Serviceable).service, t.name).toBeUndefined();
      expect(serviced(o), o.name).toBe(true);
    } finally { for (const s of spies) s.mockRestore(); }
  }, 300000);

  it('refuse the dead group as a whole, every beam and slab with no service state and a refusal naming its cases and the engine reason, where one of two dead cases lacks a shell', async () => {
    await solveSevenStorey(false);
    setSheetCode('en1992-1-1');
    const serviced = (r: { demand: unknown }) => { const sv = (r.demand as Serviceable).service; return !!sv && !sv.unsolved; };
    const all = buildSheetRows();
    const keysOf = (rows: typeof all) => ({ beam: rows.beam.map((r) => r.key).sort(), slab: rows.slab.map((r) => r.key).sort() });
    const keysBefore = keysOf(all);
    const before = all.slab.filter((r) => serviced(r) && (r.demand as Serviceable).service!.strip?.reference !== 'root');
    expect(before.length).toBeGreaterThan(1);
    const dropped = Number(before[0]!.demand.memberKeys!.find((k) => k.startsWith('q'))!.slice(1));
    const dead = modelStore.model.loadCases.find((c) => c.type === 'D')!;
    const real = resultsStore.perCase3D;
    const cut = new Map(real);
    const combos = new Map(resultsStore.perCombo3D);
    expect(real.get(dead.id)!.quadStresses!.some((q) => q.elementId === dropped)).toBe(true);
    const second = modelStore.addLoadCase('D2', 'D');
    cut.set(second, { ...real.get(dead.id)!, quadStresses: real.get(dead.id)!.quadStresses!.filter((q) => q.elementId !== dropped) });
    const spies = [vi.spyOn(resultsStore, 'perCase3D', 'get').mockImplementation(() => cut), vi.spyOn(resultsStore, 'perCombo3D', 'get').mockImplementation(() => combos)];
    try {
      const rows = buildSheetRows();
      expect(keysOf(rows)).toEqual(keysBefore);
      const members = [...rows.beam, ...rows.slab].map((r) => [r.name, r.demand as Serviceable] as const);
      expect(members.length).toBeGreaterThan(before.length);
      for (const [name, m] of members) {
        expect(m.service, name).toBeUndefined();
        expect(m.serviceRefusal?.cases, name).toEqual([dead.name, 'D2']);
        expect(m.serviceRefusal?.message, name).toMatch(/^\{e:/);
        expect(localizeCriterion(m.serviceRefusal?.message, (k) => k), name).toContain('lists its quads differently');
      }
    } finally { for (const s of spies) s.mockRestore(); modelStore.removeLoadCase(second); }
  }, 300000);

  it('fail their deflection, never read it, while a roof live load has no service combination to read it with', async () => {
    await solveSevenStorey();
    expect(modelStore.model.loadCases.some((c) => c.type === 'Lr')).toBe(true);
    for (const code of Object.keys(NO_SERVICE) as Array<keyof typeof NO_SERVICE>) {
      setSheetCode(code);
      const slabs = buildSheetRows().slab;
      for (const name of BALCONIES) {
        const r = slabs.find((x) => x.name === name)!;
        const at = `${code} ${name}`;
        expect(r.status, at).toBe('fail');
        expect(r.verifications.filter((v) => !v.ok).map((v) => v.label), at).toContain(NO_SERVICE[code]);
        expect(r.verifications.some((v) => v.label.endsWith('.deflection')), at).toBe(false);
      }
    }
  }, 600_000);

  it('leave out of plans and schedule only the bars that reach into a failing balcony: every other panel of its floor stays, its neighbours named incomplete', async () => {
    await solveSevenStorey();
    setSheetCode('cirsoc201-2025');
    const rows = buildSheetRows();
    const failing = unverifiedRows(rows).filter((r) => r.family === 'slab').map((r) => r.name);
    expect([...failing].sort()).toEqual([...BALCONIES].sort());
    const built = verifiedRows(rows), kept = new Set(built.slab.map((r) => r.key));
    const incomplete = incompleteRows(rows);
    expect(incomplete.length).toBeGreaterThan(0);
    const scheduled = new Set(sheetsSchedule(rows).rows.filter((r) => r.family === 'slab').map((r) => r.level));
    for (const balcony of BALCONIES) {
      const b = rows.slab.find((r) => r.name === balcony)!;
      const floor = rows.slab.filter((r) => r.level === b.level && r.key !== b.key);
      expect(floor.length, balcony).toBeGreaterThan(1);
      const plan = built.slabPlan.find((p) => p.level === b.level)!;
      for (const r of floor) {
        expect(kept.has(r.key), `${balcony} ${r.name}`).toBe(true);
        expect(plan.packages.some((pk) => pk.panels.includes(r.key)), `${balcony} ${r.name}`).toBe(true);
      }
      expect(scheduled.has(b.level), balcony).toBe(true);
      expect(plan.packages.some((pk) => pk.panels.includes(b.key)), balcony).toBe(false);
      const neighbours = new Set(rows.slabPlan.find((p) => p.level === b.level)!.packages.filter((pk) => pk.panels.includes(b.key)).flatMap((pk) => pk.panels).filter((k) => k !== b.key));
      expect(neighbours.size, balcony).toBeGreaterThan(0);
      expect(incomplete.filter((r) => r.level === b.level).map((r) => r.key).sort(), balcony).toEqual([...neighbours].sort());
      for (const r of incomplete.filter((x) => x.level === b.level)) expect(r.with, `${balcony} ${r.name}`).toEqual([balcony]);
    }
  }, 600_000);

  it('verify their deflection with the root strip\'s moment, tension-controlled, in CIRSOC and ACI, once the roof live load is taken out; TS 500 asks for more depth than they have', async () => {
    await solveSevenStorey(false);
    expect(modelStore.model.loadCases.some((c) => c.type === 'Lr')).toBe(false);
    const root = [...modelStore.model.elements.values()].find((e) => [e.nodeI, e.nodeJ].every((n) => { const p = modelStore.model.nodes.get(n)!; return p.x === 16 && (p.z ?? 0) === 3.5; }))!;
    const supportB = modelStore.model.sections.get(root.sectionId)!.b!;
    expect(supportB).toBe(0.3);
    const limitMm = ((18 - 16) - supportB / 2) / 240 * 1000;
    for (const code of ['cirsoc201-2025', 'aci318-19'] as const) {
      setSheetCode(code);
      const balconies = buildSheetRows().slab.filter((r) => (r.demand as Serviceable).service?.strip?.reference === 'root');
      expect(balconies.map((r) => r.name), code).toEqual(['L4', 'L11', 'L18', 'L25', 'L32', 'L39', 'L46']);
      for (const r of balconies) {
        const at = `${code} ${r.name}`;
        expect(r.status, at).not.toBe('fail');
        expect(r.verifications.filter((v) => !v.ok).map((v) => v.label), at).toEqual([]);
        const sv = (r.demand as Serviceable).service!;
        expect(sv.dead.m, at).toBeLessThan(0.6 * r.demand.m.topX.value);
        const defl = r.verifications.find((v) => v.label.endsWith('.deflection'))!;
        const delta = Number(/Δ = ([\d,.]+) mm/.exec(defl.demand!)![1]!.replace(',', '.'));
        expect(delta, at).toBeGreaterThan(0);
        expect(defl.capacity, at).toMatch(/ℓ\/240 = 7[,.]7 mm/);
        expect(Math.abs(defl.ratio! * limitMm - delta), at).toBeLessThan(0.05 + 1e-9);
        expect(delta, at).toBeLessThanOrEqual(limitMm + 0.05);
        expect(defl.ratio!, at).toBeLessThanOrEqual(1 + 1e-9);
        expect(r.byDeflection, at).toBe(true);
        const [hint] = resizeHints(r);
        expect(hint, at).toMatchObject({ what: 'slabH', direction: 'stiffen', from: [0.15] });
        const thicker = redesignerOf(r.key)!({ ...r.demand, h: hint!.to![0]! } as never) as typeof r;
        expect(thicker.status, at).not.toBe('fail');
        expect(thicker.byDeflection, at).toBeUndefined();
        const thinner = redesignerOf(r.key)!({ ...r.demand, h: hint!.to![0]! - 0.01 } as never) as typeof r;
        expect(thinner.status === 'fail' || thinner.byDeflection === true, at).toBe(true);
      }
    }
    setSheetCode('ts500-2000');
    const thin = buildSheetRows().slab.filter((r) => BALCONIES.includes(r.name));
    expect(thin.map((r) => r.name)).toEqual(BALCONIES);
    for (const r of thin) {
      expect(r.verifications.filter((v) => !v.ok).map((v) => [v.label, v.clause]), `11.2.2: ℓn/12 = ${(2 - supportB / 2) / 12} m`).toEqual([['rcSheets.v.wallThickness', '11.2.2']]);
      expect(noArrangement(r), r.name).toBe(true);
      const [other] = alternatives(r);
      expect(other, r.name).toBeDefined();
      const thicker = redesignerOf(r.key)!({ ...r.demand, h: 0.16 } as never) as typeof r;
      expect(thicker.verifications.find((v) => v.label === 'rcSheets.v.wallThickness')!.ok, r.name).toBe(true);
    }
  }, 600_000);
});
