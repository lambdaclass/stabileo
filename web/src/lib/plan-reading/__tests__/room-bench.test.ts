import { describe, expect, it } from 'vitest';
import bench from './fixtures/room-bench.json';
import { decideUse, useClaims, type RoomFeatures } from '../room-uses';
import { ROOM_RULES } from '../room-rules';
import type { RoomUse } from '../types';

interface Row { plan: string; truth: RoomUse; areaM2: number; widthM: number; lengthM: number; doors: number; windows: number; furnitureLinesPerM2: number | null; labelled: boolean }
const rows = bench.rows as Row[];
const features = (r: Row): RoomFeatures => ({ areaM2: r.areaM2, widthM: r.widthM, lengthM: r.lengthM, doors: r.doors, windows: r.windows, furnitureLinesPerM2: r.furnitureLinesPerM2, labels: [] });

/** Each rule's main claim on a room: the one it weighs most. */
const strongest = (claims: ReturnType<typeof useClaims>) => [...new Map([...claims].sort((a, b) => a.weight - b.weight).map((c) => [c.rule, c])).values()];

/** The minimum share of right claims each status asks of a rule on the bench. */
const PRECISION = { checked: 0.95, experimental: 0.6 } as const;

describe('the room rules on the bench of labelled rooms, their labels hidden', () => {
  it('never tells a room\'s use with confidence and gets it wrong', () => {
    const wrong = rows.flatMap((r) => { const d = decideUse(useClaims(features(r), 'dxf')); return d.certainty !== 'uncertain' && d.use !== r.truth ? [`${r.plan} ${r.areaM2} m²: ${d.use} for ${r.truth}`] : []; });
    expect(wrong).toEqual([]);
  });

  it('is right on nine in ten of the rooms it decides from the drawing alone, and decides more than half', () => {
    const decided = rows.map((r) => ({ r, d: decideUse(useClaims(features(r), 'dxf')) })).filter((x) => x.d.use !== 'unknown');
    const right = decided.filter((x) => x.d.use === x.r.truth).length;
    expect(right / decided.length).toBeGreaterThanOrEqual(0.9);
    expect(decided.length / rows.length).toBeGreaterThanOrEqual(0.5);
  });

  it('holds every rule to the precision its status claims for drawings', () => {
    const tally = new Map<string, { right: number; all: number }>();
    for (const r of rows) for (const c of strongest(useClaims(features(r), 'dxf'))) {
      if (c.weight <= 0 || c.rule === 'room.area.range') continue;
      const t = tally.get(c.rule) ?? { right: 0, all: 0 };
      t.all++; if (c.use === r.truth) t.right++;
      tally.set(c.rule, t);
    }
    for (const [id, t] of tally) {
      const status = ROOM_RULES.rules[id]!.byKind.dxf.status;
      if (status !== 'checked' && status !== 'experimental') continue;
      expect(t.right / t.all, `${id}: ${t.right} of ${t.all}`).toBeGreaterThanOrEqual(PRECISION[status]);
    }
  });

  it('keeps every labelled room inside the areas its use may have', () => {
    const ranges = ROOM_RULES.rules['room.area.range']!.ranges!;
    for (const r of rows) {
      const range = ranges[r.truth];
      if (!range) continue;
      expect(r.areaM2, `${r.plan} ${r.truth}`).toBeGreaterThanOrEqual(range.possible[0]);
      expect(r.areaM2, `${r.plan} ${r.truth}`).toBeLessThanOrEqual(range.possible[1]);
    }
  });
});
