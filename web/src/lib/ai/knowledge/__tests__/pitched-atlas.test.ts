import { describe, expect, it } from 'vitest';
import { atlasTable, queryAtlas, type AtlasRow, type AtlasTable, type AtlasTypology } from '../atlas';
import { queryPitched } from '../pitched-atlas';
import { findProfile } from '../../../engine/generators/profile-resolve';

const ask = { spanM: 24, liveKnM2: 1, deadKnM2: 0.35, spacingM: 6 };
const rowOf = (typ: AtlasTypology, q: Parameters<typeof queryPitched>[0], t?: AtlasTable): AtlasRow | undefined => { const a = queryPitched(q, t); return a.inDomain ? a.rows.find((r) => r.typology === typ) : undefined; };
/** The table without the cases a condition holds for. */
const without = (drop: (s: AtlasTable['scenarios'][number]) => boolean): AtlasTable => { const t = atlasTable(); return { ...t, rows: t.rows.filter((r) => !drop(t.scenarios[r[0]]!)), scenarios: t.scenarios.map((s) => (drop(s) ? { ...s, slopeDeg: -1 } : s)) }; };
const spread = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return { least: s[0]!, middle: s[Math.floor(s.length / 2)]!, most: s.at(-1)! }; };

describe('the study read for a pitched roof', () => {
  it('gives a case it was computed at as it is', () => {
    const own = queryAtlas({ ...ask, slopeDeg: 10 }), read = queryPitched({ ...ask, slopeDeg: 10 });
    if (!own.inDomain || !read.inDomain) throw new Error('outside');
    expect(read.rows.map((r) => [r.typology, r.kgM2, r.panels, r.profiles])).toEqual(own.rows.map((r) => [r.typology, r.kgM2, r.panels, r.profiles]));
    expect(read.rows.every((r) => !r.interpolated && !r.equivalent)).toBe(true);
  });

  it('predicts a slope left out of the table from its neighbours: trapezoidal within 15 %, triangular never lighter than 5 % under', () => {
    const errors: Record<'trap' | 'tri', number[]> = { trap: [], tri: [] };
    for (const slopeDeg of [5, 8, 10, 15, 20, 25]) {
      const table = without((s) => s.slopeDeg === slopeDeg);
      for (const spanM of [12, 15, 18, 24, 30, 36]) for (const suctionKnM2 of [0, 1.2]) {
        const own = queryAtlas({ ...ask, spanM, suctionKnM2, slopeDeg });
        if (!own.inDomain) continue;
        for (const r of own.rows) {
          const kind = r.typology.startsWith('trapecial') ? 'trap' as const : r.typology.startsWith('triangular') ? 'tri' as const : null;
          const read = kind && rowOf(r.typology, { ...ask, spanM, suctionKnM2, slopeDeg }, table);
          if (kind && read) errors[kind].push(read.kgM2 / r.kgM2 - 1);
        }
      }
    }
    const trap = spread(errors.trap), tri = spread(errors.tri);
    expect(errors.trap.length).toBeGreaterThan(50);
    expect(errors.tri.length).toBeGreaterThan(80);
    expect(trap.least).toBeGreaterThan(-0.07);
    expect(trap.most).toBeLessThan(0.15);
    expect(Math.abs(trap.middle)).toBeLessThan(0.02);
    expect(tri.least).toBeGreaterThan(-0.05);
    expect(tri.most).toBeLessThan(0.3);
  });

  it('takes a triangular truss\'s depth from its slope, not from its neighbours', () => {
    const r = rowOf('triangular_pratt', { ...ask, slopeDeg: 17 })!;
    expect(r.depthM).toBeCloseTo(12 * Math.tan((17 * Math.PI) / 180), 2);
    expect(r.interpolated).toBe(true);
    const [flatter, steeper] = [15, 20].map((slopeDeg) => rowOf('triangular_pratt', { ...ask, slopeDeg })!);
    expect(r.kgM2).toBeLessThan(flatter!.kgM2);
    expect(r.kgM2).toBeGreaterThan(steeper!.kgM2);
    expect(r.profiles).toEqual(flatter!.profiles);
  });

  it('starts a roof read just past a computed case from about that case\'s profiles, never lighter, not from the next heavier case', () => {
    const area = (r: AtlasRow) => findProfile(r.profiles.topChord)!.a + findProfile(r.profiles.bottomChord)!.a;
    for (const slopeDeg of [5, 10, 15]) for (const spanM of [24, 30]) {
      const q = { ...ask, slopeDeg, spanM }, at = (spacingM: number) => rowOf('trapecial_pratt', { ...q, spacingM })!;
      const [below, just, above] = [at(4), at(4.1), at(6)];
      expect(area(just), `${spanM} m at ${slopeDeg}°`).toBeGreaterThanOrEqual(area(below));
      expect(area(just), `${spanM} m at ${slopeDeg}°`).toBeLessThan(area(above));
    }
  });

  it('reads other loads at the spacing whose line loads are no lighter, and weighs the truss over the spacing asked for', () => {
    const same = rowOf('trapecial_pratt', { ...ask, slopeDeg: 5, spacingM: 8 })!;
    const lighter = rowOf('trapecial_pratt', { ...ask, slopeDeg: 5, spacingM: 10, liveKnM2: 0.8, deadKnM2: 0.28 })!;
    expect(lighter.equivalent).toBe(true);
    expect(lighter.kgM2 * 10).toBeCloseTo(same.kgM2 * 8, 0);
    expect(lighter.profiles).toEqual(same.profiles);
  });

  it('says why it does not apply: a slope or a live load past the study, a suction under other loads, a place\'s wind', () => {
    const reason = (q: Partial<Parameters<typeof queryPitched>[0]>) => { const a = queryPitched({ ...ask, slopeDeg: 10, ...q }); return a.inDomain ? null : a.reasons[0]!.key; };
    expect(reason({ slopeDeg: 40 })).toBe('knowledge.out.slope');
    expect(reason({ slopeDeg: 1 })).toBe('knowledge.out.slope');
    expect(reason({ liveKnM2: 4 })).toBe('knowledge.out.live');
    expect(reason({ liveKnM2: 0.1, deadKnM2: 0.1 })).toBe('knowledge.out.live');
    expect(reason({ suctionKnM2: 1.2, liveKnM2: 0.6 })).toBe('knowledge.out.suction');
    expect(reason({ suctionKnM2: 0.9 })).toBe('knowledge.out.suction');
    expect(reason({ lateral: true })).toBe('knowledge.out.lateral');
    expect(reason({ spanM: 60 })).toBe('knowledge.out.span');
  });

  it('gives the live loads it does cover at the spacing asked for, and its ends are covered', () => {
    const a = queryPitched({ ...ask, slopeDeg: 10, liveKnM2: 4 });
    if (a.inDomain) throw new Error('inside');
    const { min, max } = a.reasons[0]!.params as { min: number; max: number };
    for (const liveKnM2 of [min + 0.01, max - 0.01]) expect(queryPitched({ ...ask, slopeDeg: 10, liveKnM2 }).inDomain, `${liveKnM2}`).toBe(true);
    for (const liveKnM2 of [min - 0.02, max + 0.02]) expect(queryPitched({ ...ask, slopeDeg: 10, liveKnM2 }).inDomain, `${liveKnM2}`).toBe(false);
  });
});
