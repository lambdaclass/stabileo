import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { groupDemand } from '../footing-choice';
import { uncoveredFootingRow } from '../footing-row';
import { beamRow, type BeamDemand, type SectionEnv } from '../beam-row';
import { beamLine, type LineLayout } from '../beam-line';
import { footingPlans } from '../plans/footing-detail';
import { drawableLevels, planDrawings, DEFAULT_PLAN_SCALES } from '../plans/sheets';
import { scheduleElements } from '../schedule/pieces';
import type { FootingContext, FootingDemand, FootingGroup, FootingRow } from '../footing-types';

const fmt = makeFmt('.');
const tr = (k: string) => k;
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] };
const o = { scale: 20, fmt, tr, code: 'cirsoc201-2025' as const, group: 'F' };

const column = (n: number, x: number, strapped = true): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, level: 'N0', at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4, storey: 3 },
  service: { combo: 'D + L', N: 600, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 840, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 150 },
  ...(strapped ? { edge: { anchor: [0, -1], source: 'lines', balance: 'strap', partners: [{ axis: 'y', key: `footing:p${n}`, nodeId: 10 + n, name: `P${n}`, L: 5, column: { b: 0.4, h: 0.4 }, permanent: 2000 }] } } : {}),
} as FootingDemand);
const stripOf = (strapped: boolean): FootingGroup => ({ kind: 'strip', members: [column(1, 0, strapped), column(2, 4, strapped), column(3, 8, strapped)], axis: 'x', reason: 'overlap' });
const strip = stripOf(true);

const env = (x: number, v: number): SectionEnv => ({ x, pos: { value: v, source: { combo: 'U', x } }, neg: { value: v, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
function strapLine(): LineLayout {
  const c = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
  const d = {
    key: 'beam:9:0', name: 'VF1', level: 'N0', length: 5, b: 0.25, h: 0.6,
    start: env(0, 40), span: env(2.5, 40), end: env(5, 40), negAny: { value: 40 }, nNegAny: 0, vu: { value: 60 }, nAtV: 0, tu: { value: 0 }, combos: [],
    env: [0, 2.5, 5].map((x) => ({ x, pos: 40, neg: 40, v: 60 })),
    supportHalf: { start: 0.2, end: 0.2 }, ends: { start: { kind: 'column', half: 0.2 }, end: { kind: 'column', half: 0.2 } },
    posts: { start: { name: 'C1', b: 0.4, h: 0.4 }, end: { name: 'P1', b: 0.4, h: 0.4 } },
    line: { group: 9, index: 0, spans: 1, startNode: 1, endNode: 11, lineName: 'VF1' },
  } as BeamDemand;
  return beamLine([beamRow(d, c as never, undefined, fmt)], c as never, undefined, fmt);
}

const uncovered = (withLine: boolean): FootingRow => {
  const r = uncoveredFootingRow(groupDemand(strip), ctx, undefined, fmt)!;
  const line = strapLine();
  return { ...r, group: { ...r.group!, straps: r.group!.straps.map((s) => (withLine ? { ...s, line } : s)) } };
};
const rows = (footing: FootingRow[]) => ({ line: [], beam: [], column: [], slab: [], slabPlan: [], wall: [], footing });
const strapPieces = (r: FootingRow) => scheduleElements({ line: [], column: [], slab: [], wall: [], footing: [r] }, { code: 'cirsoc201-2025', slabCover: 0.02 }).flatMap((e) => e.pieces);

describe('an uncovered strip whose straps have their beams', () => {
  const r = uncovered(true);

  it.skip('known wrong result: #2670 schedules the straps\' bars and draws them on its plan sheet with their schedule', () => {
    expect(r.uncovered).toBe(true);
    expect(r.group!.straps.length).toBeGreaterThan(0);
    expect(strapPieces(r).length).toBeGreaterThan(0);
    const ds = footingPlans(r, o);
    expect(ds.map((d) => d.key)).toEqual(expect.arrayContaining([`${r.key}:plan`]));
    const plan = ds.find((d) => d.key === `${r.key}:plan`)!;
    expect(plan.primitives.filter((p) => p.kind === 'text' && /VF1/.test(String((p as { text?: string }).text)))).toHaveLength(r.group!.straps.length);
    expect(plan.primitives.some((p) => /ST-ARM/.test(p.layer))).toBe(false);
    expect(ds.map((d) => d.key)).toContain(`${r.key}-bbs`);
  });

  it.skip('known wrong result: #2670 is offered on the footing family\'s levels and drawn by the plan export', () => {
    expect(drawableLevels(rows([r])).footing).toEqual([r.level ?? '']);
    const { drawings } = planDrawings(rows([r]), { families: ['footing'], levels: null }, { format: 'A3', scales: DEFAULT_PLAN_SCALES, code: 'cirsoc201-2025', endZones: false, slabCover: 0.02, fmt, tr });
    expect(drawings.map((d) => d.key)).toContain(`${r.key}:plan`);
  });
});

describe('an uncovered footing with nothing to build', () => {
  it('draws no sheet for a strip whose straps have no beam yet, and does not offer its level', () => {
    const r = uncovered(false);
    expect(strapPieces(r)).toEqual([]);
    expect(footingPlans(r, o)).toEqual([]);
    expect(drawableLevels(rows([r])).footing).toEqual([]);
  });

  it('still draws a covered strip as before', () => {
    const r = rulesFor('cirsoc201-2025').footingRow(groupDemand(stripOf(false)), ctx, undefined, fmt)!;
    expect(r.uncovered).toBeFalsy();
    expect(footingPlans(r, o).map((d) => d.key)).toEqual(expect.arrayContaining([`${r.key}:plan`, `${r.key}:sec`]));
    expect(drawableLevels(rows([r])).footing).toEqual([r.level ?? '']);
  });
});
