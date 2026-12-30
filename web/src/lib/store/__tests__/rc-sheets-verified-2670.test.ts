import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import '../index';
import { buildPlanExport, planRows, refusedPlans } from '../rc-plans-export';
import type { StructurePlan } from '../../rc-sheets/structure-plan';
import { sheetsSchedule } from '../rc-sheets-schedule';
import { noArrangement, rowNeeds, unverifiedProposal } from '../rc-sheets-resize';
import { unverifiedRows, verifiedRows } from '../rc-sheets-verified';
import type { SheetRows } from '../rc-sheets.svelte';
import { check } from '../../rc-sheets/types';
import { WALL_MESH_CHECK } from '../../rc-sheets/wall-mesh-notice';
import { DEFAULT_PLAN_SCALES } from '../../rc-sheets/plans/sheets';
import { columnStack, fmt, tr, wall } from '../../rc-sheets/plans/__tests__/fixtures';
import { structurePlanDrawing } from '../../rc-sheets/plans/structure-plan';
import en from '../../i18n/locales/en';

const verified = wall();
const meshRefused = { ...wall(), key: 'wall:2:0', name: 'M2', status: 'fail' as const, verifications: [...wall().verifications, check(WALL_MESH_CHECK, false, { clause: '', demand: '1', capacity: '≥ 2' })] };
const handSet = { ...meshRefused, key: 'wall:3:0', name: 'M3', isAdopted: true };
const rowsOf = (walls: SheetRows['wall']): SheetRows => ({ beam: [], line: [], column: columnStack(), slab: [], slabPlan: [], wall: walls, punching: [], footing: [], stair: [], code: 'CIRSOC 201-2025', basis: 'combinations', combos: 1 });
const project = { name: 'P', author: '', licence: '', date: '2026-12-02' };
const wallPlan = (rows: SheetRows, key: string) => buildPlanExport(rows, { selection: { families: [], levels: null, element: key }, format: 'A3', scales: DEFAULT_PLAN_SCALES, dxf: true, pdf: false, author: '', licence: '' }, tr, project, 'p');
const wallMarks = (rows: SheetRows, key: string) => sheetsSchedule(rows).rows.filter((r) => r.family === 'wall' && r.elements.includes(key)).length;

beforeEach(() => { modelStore.clear(); });

describe('a wall that fails only its mesh check is not built from', () => {
  it('is an unverified proposal that needs a finer mesh, not one with no reinforcement possible', () => {
    expect(verified.status).not.toBe('fail');
    expect(rowNeeds(meshRefused)).toBe('rcSheets.status.needsMesh');
    expect(noArrangement(meshRefused)).toBe(false);
    expect(unverifiedProposal(meshRefused)).toBe(true);
    expect(unverifiedProposal(verified)).toBe(false);
    expect(unverifiedProposal(handSet)).toBe(false);
  });

  it('is left out of the plans export, by itself and in its family, and named as not verified', () => {
    const rows = rowsOf([verified, meshRefused]);
    expect(refusedPlans(rows, { families: ['vertical'], levels: null })).toEqual(['M2']);
    expect(refusedPlans(rows, { families: [], levels: null, element: meshRefused.key })).toEqual(['M2']);
    expect(wallPlan(rows, meshRefused.key).sheets).toBe(0);
    expect(wallPlan(rows, verified.key).sheets).toBeGreaterThan(0);
    expect(en['rcSheets.plans.refused']).toBe('Not verified, not drawn: {names}.');
  });

  it('puts no bar in the bending schedule, while a verified wall and the columns keep theirs', () => {
    const rows = rowsOf([verified, meshRefused]);
    expect(wallMarks(rowsOf([meshRefused]), meshRefused.key)).toBe(0);
    expect(wallMarks(rows, meshRefused.key)).toBe(0);
    expect(wallMarks(rows, verified.key)).toBeGreaterThan(0);
    expect(sheetsSchedule(rows).rows.filter((r) => r.family === 'column').length).toBeGreaterThan(0);
    expect(unverifiedRows(rows).map((r) => r.name)).toEqual(['M2']);
    expect(verifiedRows(rows).wall.map((r) => r.name)).toEqual(['M1']);
  });

  it('keeps bars set by hand, which are the engineer\'s, in the plans and the schedule', () => {
    const rows = rowsOf([handSet]);
    expect(refusedPlans(rows, { families: ['vertical'], levels: null })).toEqual([]);
    expect(wallMarks(rows, handSet.key)).toBeGreaterThan(0);
  });
});

describe('the structure plans of an export', () => {
  it('keep the geometry of a member that does not verify, without its bars', () => {
    const rows = rowsOf([verified, meshRefused]);
    const item = (r: typeof verified) => ({ kind: 'wall' as const, key: r.key, name: r.name, status: 'ok' as const, bars: 'Ø10 c/20', a: [0, 0] as [number, number], b: [3, 0] as [number, number], thickness: r.thickness, outline: [] });
    const col = { kind: 'column' as const, key: 'column:9:0', name: 'C9', status: 'ok' as const, bars: '4Ø16', at: [0, 0] as [number, number], rotDeg: 0, b: 0.3, h: 0.3, outline: [], rebars: [{ at: [0, 0] as [number, number], dia: 16 }] };
    const plan = { family: 'vertical' as const, level: 'N1', items: [item(verified), item(meshRefused), col], unplaced: [], slabs: [], axes: [], bounds: { x0: 0, y0: 0, x1: 4, y1: 3 } } as unknown as StructurePlan;
    const items = planRows(rows, { families: ['vertical'], levels: null }, [plan]).structure.flatMap((sp) => sp.items);
    expect(items.map((it) => it.key)).toEqual([verified.key, meshRefused.key, col.key]);
    expect(items[1]).toEqual({ ...item(meshRefused), bars: '', notVerified: true });
    expect(items[0]).toEqual(item(verified));
    expect(items[2]).toEqual(col);
    const refusedCol = planRows({ ...rows, column: [{ ...columnStack()[0]!, key: col.key, status: 'fail', isAdopted: false }] }, { families: ['vertical'], levels: null }, [plan]).structure.flatMap((sp) => sp.items)[2]!;
    expect(refusedCol).toEqual({ ...col, bars: '', rebars: [], notVerified: true });
  });

  it('label a member that does not verify Not verified, a hand-set one with its bars kept, and a verified one plainly', () => {
    const rows = rowsOf([verified, meshRefused, handSet]);
    const item = (r: typeof verified) => ({ kind: 'wall' as const, key: r.key, name: r.name, status: 'ok' as const, bars: 'Ø10 c/20', a: [0, 0] as [number, number], b: [3, 0] as [number, number], thickness: r.thickness, outline: [] });
    const plan = { family: 'vertical' as const, level: 'N1', items: [item(verified), item(meshRefused), item(handSet)], unplaced: [], slabs: [], axes: [], bounds: { x0: 0, y0: 0, x1: 4, y1: 3 } } as unknown as StructurePlan;
    const sp = planRows(rows, { families: ['vertical'], levels: null }, [plan]).structure[0]!;
    expect(sp.items.map((it) => it.notVerified ?? false)).toEqual([false, true, true]);
    expect(sp.items[2]).toEqual({ ...item(handSet), notVerified: true });
    const texts = structurePlanDrawing(sp, { scale: 100, fmt, tr, group: 'g' }).primitives.flatMap((p) => (p.kind === 'text' ? [p.text] : []));
    const of = (n: string) => texts.filter((t) => t.startsWith(`${n} `));
    expect(of('M1')).toHaveLength(1);
    expect(of('M1')[0]).not.toContain('rcSheets.fig.unverified');
    expect(of('M2')).toEqual([expect.stringMatching(/ · rcSheets\.fig\.unverified$/)]);
    expect(of('M3')).toEqual([expect.stringMatching(/ · rcSheets\.fig\.unverified$/)]);
  });
});
