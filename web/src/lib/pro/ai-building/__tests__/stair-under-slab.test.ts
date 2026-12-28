import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore, resultsStore, uiStore } from '../../../store';
import { historyStore } from '../../../store/history.svelte';
import { meshBeforeAnalysis } from '../../../store/physical-plates';
import { slabOutlines } from '../../../model/building/slab-outlines';
import { outcomeFromToolCall } from '../../../ai/capabilities/build-model';
import { draftFindings, noteRefused } from '../../../ai/draft-check';
import { draftBuilding } from '../draft';
import type { Pt } from '../../../plan-reading/types';
import { flight, reading } from './reading-fixture';

/**
 * A house of 8 m by 5 m with a straight stair 1 m wide, from (6, 4.9) to (6, 1.1): its flight
 * covers 1 × 3.8 = 3.8 m² of plan. A slab written over the whole floor lies over it; one written
 * around a slot of 1.2 m by 4 m (x 5.4 to 6.6, y 1 to 5) leaves it open: 40 − 4.8 = 35.2 m².
 */
const WHOLE: Array<[number, number]> = [[0, 0], [8, 0], [8, 5], [0, 5]];
const AROUND_SLOT: Array<[number, number]> = [[0, 0], [8, 0], [8, 5], [6.6, 5], [6.6, 1], [5.4, 1], [5.4, 5], [0, 5]];
const SLOT: Pt[] = [[5.4, 1], [6.6, 1], [6.6, 5], [5.4, 5]];
const PATH: Array<[number, number]> = [[6, 4.9], [6, 1.1]];
const RING: Array<[number, number]> = [[0, 0], [8, 0], [8, 1], [8, 5], [0, 5], [0, 1]];
type Storeys = Array<[name: string, z: number]>;

function house(levels: Storeys, o: { outline?: Array<[number, number]>; stairs?: number } = {}) {
  const upper = levels.slice(1).map(([name]) => name);
  return {
    levels: levels.map(([name, elevation]) => ({ name, elevation })),
    columns: RING.map((at) => ({ at, b: 0.3, h: 0.3, from: levels[0]![0], to: levels.at(-1)![0] })),
    beams: upper.flatMap((level) => [...RING.map((from, k) => ({ level, from, to: RING[(k + 1) % RING.length], b: 0.2, h: 0.5 })), { level, from: [0, 1], to: [8, 1], b: 0.2, h: 0.5 }]),
    slabs: upper.map((level) => ({ level, outline: o.outline ?? WHOLE, thickness: 0.15 })),
    stairs: levels.slice(0, o.stairs ?? levels.length - 1).map(([bottom], k) => ({ path: PATH, width: 1, bottom, top: levels[k + 1]![0], plates: false })),
    dead_load: 0, live_load: 5, interpretation: 'a house',
  };
}

function draft(spec: Record<string, unknown>, confirmed: ReturnType<typeof reading> | null = null): { refused: string[]; problems: string[] } {
  uiStore.analysisMode = 'pro';
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
  meshBeforeAnalysis.value = true;
  const o = outcomeFromToolCall('create_building_on_plan', spec, undefined, true);
  if (o?.kind !== 'building') throw new Error(`not a building: ${o?.kind}`);
  return draftBuilding(o.spec, confirmed ? { reading: confirmed } : {}) as unknown as { refused: string[]; problems: string[] };
}

const slabArea = (z: number) => {
  const of = (p: ReadonlyArray<{ x: number; y: number }>) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]!; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;
  return slabOutlines().filter((s) => Math.abs(s.z - z) < 1e-6).reduce((sum, s) => sum + of(s.pts) - s.holes.reduce((h, ring) => h + of(ring), 0), 0);
};

beforeEach(() => noteRefused([], []));

describe('a stair written under a closed slab, with no confirmed reading', () => {
  it('is a problem that names the stair, the slab, its level and the area, and the draft is not as asked', () => {
    const made = draft(house([['PB', 0], ['P1', 3]]));
    expect(slabArea(3), 'nothing is cut that was not asked').toBeCloseTo(40, 6);
    expect(made.problems).toEqual([expect.stringMatching(/^stair 1 \(PB→P1\): slab .+ at 3\.00 m still lies over 3\.80 m² of its well$/)]);

    noteRefused(made.refused, made.problems);
    const errors = draftFindings(true).filter((f) => f.severity === 'error');
    expect(errors.map((f) => f.text).join(' ')).toContain('still lies over 3.80 m² of its well');
  });

  it('on a typical floor and on the last one, each slab is named with its level', () => {
    const made = draft(house([['PB', 0], ['P1', 3], ['P2', 6]]));
    expect(made.problems).toEqual([
      expect.stringMatching(/^stair 1 \(PB→P1\): slab .+ at 3\.00 m still lies over 3\.80 m² of its well$/),
      expect.stringMatching(/^stair 2 \(P1→P2\): slab .+ at 6\.00 m still lies over 3\.80 m² of its well$/),
    ]);
  });

  it('a stair up to the roof is under the roof slab too', () => {
    const made = draft(house([['PB', 0], ['P1', 3], ['Roof', 6]]));
    expect(made.problems.some((p) => /^stair 2 \(P1→Roof\): slab .+ at 6\.00 m still lies over 3\.80 m² of its well$/.test(p))).toBe(true);
  });

  it('a slab above the last stair is not over its well', () => {
    const made = draft(house([['PB', 0], ['P1', 3], ['P2', 6]], { stairs: 1 }));
    expect(made.problems).toEqual([expect.stringMatching(/^stair 1 \(PB→P1\): slab .+ at 3\.00 m still lies over/)]);
  });
});

describe('a stair whose well is open', () => {
  it('written by hand around the slot: 35.2 m² of slab and no problem', () => {
    const made = draft(house([['PB', 0], ['P1', 3]], { outline: AROUND_SLOT }));
    expect(slabArea(3)).toBeCloseTo(35.2, 6);
    expect(made.problems).toEqual([]);
  });

  it('with a confirmed reading the well is cut as before: 35.2 m² and no problem', () => {
    const levels: Storeys = [['PB', 0], ['P1', 3]];
    const confirmed = reading(levels, [flight('PB', 0, 'P1', { wellShape: [SLOT], path: PATH.map((p) => [p[0], p[1]] as Pt), width: 1, risers: null, landingRun: null })]);
    const made = draft(house(levels), confirmed);
    expect(slabArea(3)).toBeCloseTo(35.2, 6);
    expect(made.problems).toEqual([]);
  });
});
