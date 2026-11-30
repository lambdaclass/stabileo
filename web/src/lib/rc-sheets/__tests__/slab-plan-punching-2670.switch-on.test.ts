import { describe, it, expect } from 'vitest';
import type { PunchingDemand } from '../punching-row';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { punchingLegs } from '../punching-bars';
import type { LevelPlan } from '../slab-plan';
import { DEFAULT_PLAN_SCALES, drawableLevels, planDrawings, type PlanRows } from '../plans/sheets';
import { slabScheduleRows } from '../plans/slab-level';
import type { SlabJointForce } from '../slab-punching';

const fmt = makeFmt('.');
const tr = (k: string) => k;
const P = (x: number, y: number) => ({ x, y, z: 3 });
const adjoining = [
  { elementId: 1, nodeIds: [1, 2, 5, 4], points: [P(0, 0), P(3, 0), P(3, 3), P(0, 3)] },
  { elementId: 2, nodeIds: [2, 3, 6, 5], points: [P(3, 0), P(6, 0), P(6, 3), P(3, 3)] },
  { elementId: 3, nodeIds: [5, 6, 9, 8], points: [P(3, 3), P(6, 3), P(6, 6), P(3, 6)] },
  { elementId: 4, nodeIds: [4, 5, 8, 7], points: [P(0, 3), P(3, 3), P(3, 6), P(0, 6)] },
];
const force: SlabJointForce = { combinationId: 1, combinationName: 'U', axialBelow: 1250, axialAbove: 600, directlyDelivered: 0, unbalancedMomentX: 0, unbalancedMomentY: 0 };
const demand = (level: string): PunchingDemand => ({
  key: 'punching:1:' + level, name: 'C1', level, thickness: 0.22, adjoining,
  joint: { nodeId: 5, at: { x: 3, y: 3 }, columnElementId: 101, b: 0.4, h: 0.4, elementBelow: 101, elementAbove: 102, forces: [force] },
});
const row = rulesFor('cirsoc201-2025').punchingRow(demand('N1'), { fc: 25, fy: 420, cover: 0.025, topBarDia: 12 }, fmt);
const other = rulesFor('cirsoc201-2025').punchingRow(demand('N2'), { fc: 25, fy: 420, cover: 0.025, topBarDia: 12 }, fmt);
const plan = {
  level: 'N1', panels: [{ key: 'slab:1', name: 'L1', rect: { x0: 0, x1: 6, y0: 0, y1: 6 }, h: 0.22, status: 'ok' }],
  beams: [], columns: [{ x: 3, y: 3, b: 0.4, h: 0.4 }], supports: [], packages: [], checks: [], anchorage: [], cantilevers: [], integrity: [], bent: false,
  rules: {},
} as unknown as LevelPlan;
const rows = (punching = [row, other]): PlanRows => ({ line: [], beam: [], column: [], slab: [], slabPlan: [plan], wall: [], punching });
const options = { format: 'A3' as const, scales: DEFAULT_PLAN_SCALES, code: 'cirsoc201-2025' as const, endZones: false, slabCover: 0.025, fmt, tr };

describe('#2670 an exported slab plan carries its punching stirrups', () => {
  it('the joint is designed with stirrups', () => {
    expect(row.figure?.reinforcement).toBeDefined();
    expect(punchingLegs(row.figure!).length).toBeGreaterThan(0);
  });

  it.skip('known wrong result: #2670: the level\'s plan draws every leg where the 3D view stands it, and its schedule lists them', () => {
    const legs = punchingLegs(row.figure!);
    const { drawings } = planDrawings(rows(), { families: ['slab'], levels: null }, options);
    const circles = drawings.flatMap((d) => d.primitives).filter((p): p is Extract<typeof p, { kind: 'circle' }> => p.kind === 'circle');
    expect(circles).toHaveLength(legs.length);
    for (const [x, y] of legs) expect(circles.some((c) => Math.abs(c.c.x - (3 + x) * 1000) < 1e-6 && Math.abs(c.c.y - (3 + y) * 1000) < 1e-6)).toBe(true);
    expect(circles.every((c) => c.dia === row.figure!.reinforcement!.legDiameter)).toBe(true);
    const schedule = slabScheduleRows(plan, 'cirsoc201-2025', 0.025, [row]);
    const stirrups = schedule.filter((r) => r.family === 'punching');
    expect(stirrups).toHaveLength(1);
    expect(stirrups[0]!.total).toBe(legs.length);
    expect(stirrups[0]!.dia).toBe(row.figure!.reinforcement!.legDiameter);
    expect(drawableLevels(rows()).slab).toEqual(['N1']);
  });

  it('a joint at another level, or a joint without stirrups, adds nothing to the plan', () => {
    const { drawings } = planDrawings(rows([other]), { families: ['slab'], levels: null }, options);
    expect(drawings.flatMap((d) => d.primitives).filter((p) => p.kind === 'circle')).toHaveLength(0);
    const bare = { ...row, figure: { ...row.figure!, reinforcement: undefined } };
    expect(slabScheduleRows(plan, 'cirsoc201-2025', 0.025, [bare]).filter((r) => r.family === 'punching')).toHaveLength(0);
  });
});
