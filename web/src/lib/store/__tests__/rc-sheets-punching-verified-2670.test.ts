import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import '../index';
import { refusedPlans } from '../rc-plans-export';
import { sheetsSchedule } from '../rc-sheets-schedule';
import { unverifiedRows, verifiedRows } from '../rc-sheets-verified';
import type { SheetRows } from '../rc-sheets.svelte';
import type { PunchingDemand, PunchingRow } from '../../rc-sheets/punching-row';
import { rulesFor } from '../../rc-sheets/codes';
import { makeFmt } from '../../rc-sheets/format';
import { punchingLegs } from '../../rc-sheets/punching-bars';
import { stirredJoints } from '../../rc-sheets/plans/slab-level';

const P = (x: number, y: number) => ({ x, y, z: 3 });
const adjoining = [
  { elementId: 1, nodeIds: [1, 2, 5, 4], points: [P(0, 0), P(3, 0), P(3, 3), P(0, 3)] },
  { elementId: 2, nodeIds: [2, 3, 6, 5], points: [P(3, 0), P(6, 0), P(6, 3), P(3, 3)] },
  { elementId: 3, nodeIds: [5, 6, 9, 8], points: [P(3, 3), P(6, 3), P(6, 6), P(3, 6)] },
  { elementId: 4, nodeIds: [4, 5, 8, 7], points: [P(0, 3), P(3, 3), P(3, 6), P(0, 6)] },
];
const demand: PunchingDemand = {
  key: 'punching:1:0', name: 'C1', level: 'N1', thickness: 0.22, adjoining,
  joint: { nodeId: 5, at: { x: 3, y: 3 }, columnElementId: 101, b: 0.4, h: 0.4, elementBelow: 101, elementAbove: 102, forces: [{ combinationId: 1, combinationName: 'U', axialBelow: 1250, axialAbove: 600, directlyDelivered: 0, unbalancedMomentX: 0, unbalancedMomentY: 0 }] },
};
const stirred = rulesFor('cirsoc201-2025').punchingRow(demand, { fc: 25, fy: 420, cover: 0.025, topBarDia: 12 }, makeFmt('.'));
const rowsOf = (punching: PunchingRow[]): SheetRows => ({ beam: [], line: [], column: [], slab: [], slabPlan: [], wall: [], punching, footing: [], stair: [], code: 'CIRSOC 201-2025', basis: 'combinations', combos: 1 });
const legMarks = (rows: SheetRows) => sheetsSchedule(rows).rows.filter((r) => r.family === 'punching').length;

beforeEach(() => { modelStore.clear(); });

describe('a punching joint whose stirrups do not verify', () => {
  it('has its stirrups left out of the plan and the schedule and is named as not drawn', () => {
    expect(stirred.status).not.toBe('fail');
    expect(punchingLegs(stirred.figure!).length).toBeGreaterThan(0);
    const failing = { ...stirred, status: 'fail' as const };
    const rows = rowsOf([failing]);
    expect(unverifiedRows(rows).map((r) => r.name)).toEqual(['C1']);
    expect(refusedPlans(rows, { families: ['slab'], levels: null })).toEqual(['C1']);
    expect(stirredJoints('N1', verifiedRows(rows).punching)).toEqual([]);
    expect(legMarks(rows)).toBe(0);
  });

  it('keeps the stirrups of a joint that verifies', () => {
    const rows = rowsOf([stirred]);
    expect(unverifiedRows(rows)).toEqual([]);
    expect(stirredJoints('N1', verifiedRows(rows).punching)).toHaveLength(1);
    expect(legMarks(rows)).toBeGreaterThan(0);
  });

  it('counts a joint the code cannot check as not verified', () => {
    expect(unverifiedRows(rowsOf([{ ...stirred, status: 'none' }])).map((r) => r.name)).toEqual(['C1']);
  });
});
