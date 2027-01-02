import { beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, tabManager, uiStore } from '../../store';
import { architecture } from '../../store/architecture';
import { siteData } from '../../store/site.svelte';
import { planIntersection, polygonArea } from '../../engine/physical/physical-frame';
import { exampleHouse, exampleWorks } from '../examples';
import { currentBuilding } from '../project';
import { roomRows } from '../quantities';
import { asPrism } from '../solids';
import { today, works } from '../works/records';
import { summaryOf } from '../works/state';
import { currentSchedule } from '../works/schedule';
import { isQuiet, pourWatch } from '../works/watch';
import { isPour } from '../works/state';

const say = (k: string, p?: Record<string, string | number>) => `${k}${p ? Object.values(p).join('|') : ''}`;

beforeEach(() => { modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro'; tabManager.init(); });

describe('the sample house', () => {
  it('has every room closed, no two walls in one place, and a frame under it', () => {
    exampleHouse(say);
    const b = currentBuilding(), rooms = roomRows(b);
    expect(rooms.map((r) => [r.number, r.closed])).toEqual(['001', '002', '003', '004', '101', '102', '103', '104', '105'].map((n) => [n, true]));
    expect(Math.min(...rooms.map((r) => r.area))).toBeGreaterThan(5);
    const walls = b.elements.filter((e) => e.kind === 'wall').map((e) => ({ e, ps: e.solids.flatMap((s) => { const p = asPrism(s); return p ? [p] : []; }) }));
    for (const [i, x] of walls.entries()) for (const y of walls.slice(i + 1)) for (const p of x.ps) for (const q of y.ps) if (p.z0 < q.z1 - 1e-6 && q.z0 < p.z1 - 1e-6) expect(planIntersection([p.polygon], [q.polygon]).reduce((s, r) => s + polygonArea(r), 0), `${x.e.mark} ${y.e.mark}`).toBeLessThan(1e-4);
    expect(b.elements.filter((e) => e.kind === 'stair')).toHaveLength(1);
    expect(architecture().sections).toHaveLength(2);
  });
  it('opens beside what the person has, which stays as it was', () => {
    modelStore.addNode(1, 2, 3);
    const tabs = tabManager.tabs.length;
    exampleHouse(say);
    expect(tabManager.tabs).toHaveLength(tabs + 1);
  });
});

describe('the sample site', () => {
  it('goes behind its plan with one sample low, one query open, and a first measurement that left that out', () => {
    exampleWorks(say);
    const d = works(), b = currentBuilding(), s = summaryOf(d, b, today()), plan = currentSchedule()!;
    expect(siteData().phases.length).toBeGreaterThan(8); expect(plan.loose).toEqual([]);
    expect(plan.done).toBeGreaterThan(0.25); expect(plan.done).toBeLessThan(plan.planned);
    expect([s.counts.accepted, s.counts.low, s.counts.poured]).toEqual([12 + 23, 12, 23]);
    expect(s.poured / s.concrete).toBeCloseTo(0.5, 2);
    expect(s.openIssues).toHaveLength(1); expect(s.changed).toEqual([]);
    for (const p of d.records.filter(isPour)) expect(isQuiet(pourWatch(p, d)), `pour ${p.number}`).toBe(true);
    const [m] = d.records.filter((r) => r.kind === 'measure');
    expect(m).toMatchObject({ number: 1, held: expect.any(Array) }); expect(m!.kind === 'measure' && m!.held).toHaveLength(12);
  });
});
