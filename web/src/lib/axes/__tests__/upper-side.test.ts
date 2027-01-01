/** Which side of a beam is on top is a matter of where it stands, not of where its local axes point: its bars and its flanges are designed the same however those are told. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { modelStore, resultsStore, uiStore } from '../../store';
import { verificationStore } from '../../store/verification.svelte';
import { designRunStore } from '../../store/design-run.svelte';
import { buildSheetRows } from '../../store/rc-sheets.svelte';
import { recognizePhysicalElements } from '../../store/physical';
import { modelFrames, sheetBars3d } from '../../store/rc-rebar-3d.svelte';
import { plannedGrowth } from '../../store/design-resize';
import { foreignRun } from '../../store/foreign-design';
import { initSolver } from '../../engine/wasm-solver';
import { flipMembers } from '../../model/edit/flip-members';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import type { Element } from '../../store/model.svelte';
import { place, type V } from './helpers/structures';
import { CODES, same, verdicts } from './helpers/verdicts';

beforeAll(async () => { await initSolver(); });
afterEach(() => { modelStore.clear(); resultsStore.clear(); verificationStore.clear(); });

/** A beam told in other words: its section as it stands is always the drawn one. `lying` gives the section a width for its depth. */
interface Telling { name: string; lying?: boolean; tell?: (id: number) => void }
const set = (f: Partial<Element>) => (id: number) => modelStore.updateElement(id, f as never);
const swapped = (id: number) => { const e = modelStore.elements.get(id)!; return { nodeI: e.nodeJ, nodeJ: e.nodeI }; };
const TELLINGS: Telling[] = [
  { name: 'rolled half a turn', tell: set({ rollAngle: 180 }) },
  { name: 'rolled minus half a turn', tell: set({ rollAngle: -180 }) },
  { name: 'rolled a quarter turn', lying: true, tell: set({ rollAngle: 90 }) },
  { name: 'rolled three quarters', lying: true, tell: set({ rollAngle: 270 }) },
  { name: 'its local y stated the other way', tell: set({ localYx: 0, localYy: -1, localYz: 0 }) },
  { name: 'its local y stated upwards', lying: true, tell: set({ localYx: 0, localYy: 0, localYz: 1 }) },
  { name: 'its local y stated downwards', lying: true, tell: set({ localYx: 0, localYy: 0, localYz: -1 }) },
  { name: 'from its other end', tell: (id) => modelStore.updateElement(id, swapped(id) as never) },
  { name: 'reversed in PRO', tell: (id) => { flipMembers([id]); } },
  { name: 'reversed in Basic', tell: (id) => { modelStore.reverseElement(id); } },
  { name: 'reversed in PRO before 2027', tell: (id) => modelStore.updateElement(id, { ...swapped(id), localYx: 0, localYy: 1, localYz: 0, rollAngle: 0 } as never) },
];

/** A portal with its beam loaded towards the columns, more on one side, and a push. */
function portal(t?: Telling, times = 1): number {
  modelStore.clear(); resultsStore.clear(); verificationStore.clear(); uiStore.analysisMode = 'pro';
  const c = modelStore.addMaterial({ name: 'H-25', e: 25000, nu: 0.2, rho: 25, fc: 25, fy: 25 } as never);
  const rect = (b: number, h: number) => modelStore.addSection({ name: `${b}x${h}`, shape: 'rect', b, h, a: b * h, iy: (b * h ** 3) / 12, iz: (h * b ** 3) / 12, j: 0.0018 } as never);
  const column = rect(0.6, 0.6), beam = t?.lying ? rect(0.5, 0.25) : rect(0.25, 0.5);
  const n = ([[0, 0, 0], [0, 0, 3], [6, 0, 3], [6, 0, 0]] as V[]).map((p) => modelStore.addNode(...p));
  const bar = (i: number, j: number, s: number) => { const e = modelStore.addElement(n[i]!, n[j]!, 'frame'); modelStore.updateElement(e, { materialId: c, sectionId: s }); return e; };
  bar(0, 1, column); bar(3, 2, column);
  const e = bar(1, 2, beam);
  for (const i of [0, 3]) modelStore.addSupport(n[i]!, 'fixed3d');
  modelStore.addDistributedLoad3D(e, 0, 0, -8, -8, undefined, undefined, 1, { frame: 'global' });
  modelStore.addDistributedLoad3D(e, 0, 0, -55 * times, -55 * times, 0, 2, 1, { frame: 'global' });
  modelStore.addDistributedLoad3D(e, 0, 0, -45 * times, -45 * times, 4, 6, 1, { frame: 'global' });
  modelStore.addNodalLoad3D(n[1]!, 18, 0, 0, 0, 0, 0, 1);
  // The loads are the structure's: only the member's own description changes.
  const loads = JSON.parse(JSON.stringify(modelStore.loads)) as typeof modelStore.loads;
  t?.tell?.(e);
  const back = modelStore.elements.get(e)!.nodeI === n[2];
  modelStore.replaceLoads(loads.map((l) => { const d = l.data as { elementId?: number; a?: number; b?: number }; return back && d.elementId === e && d.b !== undefined ? { ...l, data: { ...d, a: 6 - d.b, b: 6 - (d.a ?? 0) } } : l; }) as never);
  const r = modelStore.solveCombinations3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setCombinationResults3D(r.perCase, r.perCombo, r.envelope);
  return e;
}

const fromLeft = <T,>(e: number, i: T, j: T): [T, T] => (place(modelStore.elements.get(e)!.nodeI)[0] < 1 ? [i, j] : [j, i]);
const near = (got: unknown, want: unknown, what: string): void => {
  if (typeof want === 'number') expect(Math.abs((got as number) - want), `${what}: ${String(got)} for ${want}`).toBeLessThan(1e-6 * Math.max(1, Math.abs(want)));
  else if (Array.isArray(want)) { expect((got as unknown[]).length, what).toBe(want.length); want.forEach((w, i) => near((got as unknown[])[i], w, `${what}[${i}]`)); }
  else expect(got, what).toEqual(want);
};

/** The beam's sheet: its moments and steel per face from the left support, and where its bars lie. */
function sheet() {
  recognizePhysicalElements();
  const rows = buildSheetRows(), row = rows.beam[0]!, d = row.demand, line = rows.line[0]!;
  const ends = [d.start, d.end], left = place(d.line!.startNode)[0] < 1 ? ends : ends.reverse();
  const bars = sheetBars3d(rows).filter((b) => b.element === line.key && !['stirrup', 'stirrupTie'].includes(b.kind)).map((b) => {
    const p = b.segments.flat() as unknown as V[], flat = p.flat(2) as number[], xs = flat.filter((_, i) => i % 3 === 0), zs = flat.filter((_, i) => i % 3 === 2);
    return [b.dia, Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  }).sort((a, b) => a[4]! - b[4]! || a[1]! - b[1]! || a[2]! - b[2]! || a[0]! - b[0]!);
  return { moments: [...left, d.span].flatMap((x) => [x.pos.value, x.neg.value]), size: [d.b, d.h], bars, up: modelFrames(rows).line(line)!.z[2] };
}

/** The beam in the Design stage: what it is asked on each face, and the bars it is given. */
function designed(e: number) {
  expect(designRunStore.computeDemands().ok).toBe(true);
  const ctx = verificationStore.contextFor(e)!, most = (c: string) => ctx.demands!.demands.find((d) => d.category === c)?.absValue ?? 0;
  const run = designRunStore.autoDesign([e], { deferDetailing: true }), out = run.outcomes!.get(e)!;
  expect(out.accepted, JSON.stringify(out.reasons)).toBeDefined();
  const bars = out.accepted!.regions!;
  const steel = (g?: { count: number; diameter: number }) => (g ? [g.count, g.diameter] : [0, 0]);
  return { asked: [most(ctx.axes.sagCategory), most(ctx.axes.hogCategory)], size: [ctx.axes.bFlex, ctx.axes.hFlex], bars: [steel(bars.bottomSpan), ...fromLeft(e, steel(bars.topStart), steel(bars.topEnd))] };
}

const area = ([n, d]: number[]) => n! * d! ** 2;

describe('a concrete beam', () => {
  it('drawn as usual is pulled on top at its supports and underneath in its span', () => {
    portal();
    const s = sheet();
    expect(s.moments[1]).toBeGreaterThan(30); expect(s.moments[3]).toBeGreaterThan(30); expect(s.moments[4]).toBeGreaterThan(30);
    expect(s.up).toBeCloseTo(1, 9);
  });
  it.each(TELLINGS)('$name has the same steel on the same faces in its sheet', (t) => {
    portal(); const want = sheet();
    portal(t); near(Object.values(sheet()), Object.values(want), t.name);
  });
  it.each(TELLINGS)('$name has the same steel on the same faces in the Design stage', (t) => {
    const want = designed(portal()); expect(area(want.bars[1]!)).toBeGreaterThan(1.2 * area(want.bars[0]!));
    near(Object.values(designed(portal(t))), Object.values(want), t.name);
  });
  it.each(TELLINGS)('$name, too shallow, is given more depth', (t) => {
    const e = portal(t, 3);
    expect(designRunStore.computeDemands().ok).toBe(true);
    designRunStore.autoDesign([e], { deferDetailing: true });
    const grow = plannedGrowth().find((g) => g.kind === 'beam')!;
    expect(grow.elementIds).toEqual([e]);
    expect(t.lying ? grow.db : grow.dh).toBeGreaterThan(0);
    expect(t.lying ? grow.dh : grow.db).toBe(0);
  });
  it.each(TELLINGS)('$name answers EN 1992 the same', (t) => {
    const rows = (e: number) => { const m = foreignRun('ec2').members.find((x) => x.elementId === e)!; return m.rows.map((r) => [r.titleKey, r.status, r.ratio, r.demand]); };
    const want = rows(portal());
    expect(want.filter((r) => typeof r[2] === 'number' && r[2] > 0.1).length).toBeGreaterThan(1);
    near(rows(portal(t)), want, t.name);
  });
});

/** A steel beam of one or two pieces with only its upper flange held, bent both ways by its clamped ends. */
function girder(pieces: 1 | 2, tell?: (id: number) => void): number[] {
  modelStore.clear(); uiStore.analysisMode = 'pro';
  const steel = modelStore.addMaterial({ name: 'S', e: 200000, nu: 0.3, rho: 78.5, fy: 250, fu: 400 } as never), p = profileByName('IPE 300')!;
  const s = modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never);
  const n = (pieces === 1 ? [0, 7] : [0, 3, 7]).map((x) => modelStore.addNode(x, 0, 4)), ids = n.slice(1).map((b, i) => {
    const e = modelStore.addElement(n[i]!, b, 'frame');
    modelStore.updateElement(e, { materialId: steel, sectionId: s, bracing: { top: pieces === 1 ? [1.5, 3, 4.5, 6] : i ? [1.5, 3] : [1.5] } } as never);
    return e;
  });
  modelStore.addSupport(n[0]!, 'fixed3d'); modelStore.addSupport(n.at(-1)!, 'fixed3d');
  for (const e of ids) modelStore.addDistributedLoad3D(e, 0.2, 0.2, -6, -6, undefined, undefined, 1, { frame: 'global' });
  tell?.(ids.at(-1)!);
  return ids;
}

describe.each(CODES)('a steel beam held along its upper flange, by %s', (code) => {
  const upright = TELLINGS.filter((t) => !t.lying && !t.name.includes('its other end') && !t.name.includes('2027'));
  it('is held where it is held however its axes are told', () => {
    girder(1); const want = verdicts(code);
    expect(want.some((r) => typeof r[3] === 'number' && r[3] > 0.3)).toBe(true);
    for (const t of upright) { girder(1, t.tell); same(verdicts(code), want, t.name); }
  });
  it('answers the same in two pieces, one of them told in other words', () => {
    girder(2); const want = verdicts(code);
    for (const t of upright) { girder(2, t.tell); same(verdicts(code), want, t.name); }
  });
});
