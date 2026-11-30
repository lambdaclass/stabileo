import { describe, expect, it } from 'vitest';
import type { DrawingInput } from '../../../sheets/compose';
import { DEFAULT_PLAN_SCALES, planDrawings, type PlanSelection } from '../sheets';
import { fmt, level, tr } from './fixtures';

const { plan, rows } = level();
const pr = { line: [], beam: [], column: [], slab: rows, slabPlan: [plan], wall: [] };
const o = { format: 'A3' as const, scales: DEFAULT_PLAN_SCALES, code: 'cirsoc201-2025' as const, endZones: false, slabCover: 0.02, fmt, tr };
const texts = (d: DrawingInput) => d.primitives.flatMap((p) => (p.kind === 'text' ? [p.text] : []));
const labelled = (ds: DrawingInput[]) => new Set(ds.filter((d) => d.key.endsWith(':top') || d.key.endsWith(':bottom')).flatMap(texts).flatMap((t) => /^(\d+) · Ø/.exec(t)?.[1] ?? []));
const scheduled = (ds: DrawingInput[]) => {
  const bbs = ds.find((d) => d.key.endsWith('-bbs'))!;
  const t = texts(bbs);
  return new Set(t.flatMap((x, i) => (t[i + 1]?.startsWith('rcSheets.bbs.kind.') ? x.split('=') : [])));
};
const serving = (key: string) => new Set(plan.packages.filter((p) => p.panels.includes(key)).map((p) => p.mark));
const drawings = (sel: PlanSelection) => planDrawings(pr, sel, o).drawings;

describe('#2670 a single slab panel exports only the bars that serve it', () => {
  it.skip.each(['L1', 'L2'])('known wrong result: #2670 panel %s alone draws and schedules only its own packages', (key) => {
    const ds = drawings({ families: [], levels: null, element: key });
    const own = serving(key);
    expect(own.size).toBeGreaterThan(0);
    expect(plan.packages.some((p) => !own.has(p.mark))).toBe(true);
    expect([...scheduled(ds)].sort()).toEqual([...own].sort());
    for (const m of labelled(ds)) expect(own.has(m)).toBe(true);
    const topOwn = plan.packages.filter((p) => p.layer === 'top' && own.has(p.mark)).map((p) => p.mark);
    expect([...labelled(ds)].sort()).toEqual(topOwn.sort());
  });

  it('the whole level still draws and schedules every package', () => {
    const ds = drawings({ families: ['slab'], levels: null });
    expect([...scheduled(ds)].sort()).toEqual(plan.packages.map((p) => p.mark).sort());
    expect([...labelled(ds)].sort()).toEqual(plan.packages.filter((p) => p.layer === 'top').map((p) => p.mark).sort());
  });
});
