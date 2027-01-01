import { describe, expect, it } from 'vitest';
import { ATLAS_SCHEMA, APP_SHAPE, atlasTable, queryAtlas, useAtlas, type AtlasTable } from '../atlas';
import { te } from '../../../i18n/engine-text';
import { findProfile } from '../../../engine/generators/profile-resolve';

describe('the truss atlas', () => {
  it('carries the provenance of both sweeps and a scenario per row', () => {
    const t = atlasTable();
    expect(t.schema).toBe(ATLAS_SCHEMA);
    expect(t.provenance.sources.map((s) => s.id)).toEqual(['atlas-v1', 'atlas-v1-302']);
    for (const s of t.provenance.sources) expect(s.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(t.rows.length).toBeGreaterThan(4000);
    expect(t.rows.every((r) => t.scenarios[r[0]] !== undefined)).toBe(true);
    const tubes = t.rows.filter((r) => t.scenarios[r[0]]!.chords === 'cf_shs' && t.scenarios[r[0]]!.webs === 'cf_shs');
    const used = new Set(tubes.flatMap((r) => [r[10], r[11], r[12], r[13]]).filter((i) => i >= 0).map((i) => t.profiles[i]!));
    expect([...used].filter((p) => !findProfile(p))).toEqual([]);
  });

  it('reads a base case (gravity, 6 m apart, braced at every node) as the sweep under CIRSOC 302 computed it, the lightest typology first', () => {
    const a = queryAtlas({ spanM: 12, liveKnM2: 0.5, deflection: 300 });
    expect(a.inDomain).toBe(true);
    if (!a.inDomain) return;
    const pratt = a.rows.find((r) => r.typology === 'pratt')!;
    expect(pratt).toMatchObject({ spanOverDepth: 7, panels: 4, kgM2: 2.28, interpolated: false, source: 'atlas-v1-302' });
    expect(pratt.profiles.topChord).toBe('CF SHS 70x70x3');
    expect(a.rows.map((r) => r.kgM2)).toEqual([...a.rows.map((r) => r.kgM2)].sort((x, y) => x - y));
  });

  it('interpolates between computed spans and loads inside one scenario, and says so', () => {
    const a = queryAtlas({ typology: 'pratt', spanM: 13, liveKnM2: 0.75, deflection: 300 });
    expect(a.inDomain).toBe(true);
    if (!a.inDomain) return;
    expect(a.rows).toHaveLength(1);
    expect(a.rows[0]!.interpolated).toBe(true);
  });

  it('answers wind suction and bottom-chord bracing from their own scenarios: Warren wins with high suction, bracing only at supports is far heavier', () => {
    const high = queryAtlas({ spanM: 24, liveKnM2: 1, suctionKnM2: 1.2 });
    expect(high.inDomain).toBe(true);
    if (!high.inDomain) return;
    expect(high.rows[0]!.typology.startsWith('warren')).toBe(true);
    expect(high.rows.every((r) => r.scenario.suctionKnM2 === 1.2)).toBe(true);
    const each = queryAtlas({ typology: 'pratt', spanM: 24, liveKnM2: 1, suctionKnM2: 1.2, bottomBracing: 'each' });
    const supports = queryAtlas({ typology: 'pratt', spanM: 24, liveKnM2: 1, suctionKnM2: 1.2, bottomBracing: 'supports' });
    if (!each.inDomain || !supports.inDomain) throw new Error('bracing scenarios');
    expect(supports.rows[0]!.kgM2 / each.rows[0]!.kgM2).toBeGreaterThan(1.5);
  });

  it('marks optima deeper than the transportable depth', () => {
    const a = queryAtlas({ typology: 'pratt', spanM: 42, liveKnM2: 1, maxDepthM: 3 });
    expect(a.inDomain && a.rows[0]!.tooDeep).toBe(a.inDomain && a.rows[0]!.depthM > 3);
  });

  it('never reads between scenarios: a suction not computed is out of domain, and said', () => {
    const a = queryAtlas({ spanM: 24, liveKnM2: 1, suctionKnM2: 0.9 });
    expect(a.inDomain).toBe(false);
    if (a.inDomain) return;
    expect(a.reasons).toEqual([{ key: 'knowledge.out.suction', params: { v: 0.9 } }]);
    const lateral = queryAtlas({ spanM: 24, liveKnM2: 1, lateral: true });
    expect(!lateral.inDomain && lateral.reasons).toEqual([{ key: 'knowledge.out.lateral' }]);
    const far = queryAtlas({ spanM: 60, liveKnM2: 1 });
    expect(!far.inDomain && far.reasons).toEqual([{ key: 'knowledge.out.span', params: { v: 60, min: expect.any(Number), max: expect.any(Number) } }]);
    const braced = queryAtlas({ spanM: 24, liveKnM2: 1, spacingM: 7, bottomBracing: 'supports' });
    expect(!braced.inDomain && braced.reasons.map((m) => te(m))).toEqual(['truss spacing of 7 m, not among those studied']);
    expect('rows' in far).toBe(false);
  });

  it('takes a newer table of the same schema, and refuses another schema', () => {
    const t = atlasTable();
    const howe = t.typologies.indexOf('howe');
    useAtlas({ ...t, id: 'atlas-next', rows: t.rows.filter((r) => r[1] === howe) } as AtlasTable);
    try {
      const a = queryAtlas({ spanM: 12, liveKnM2: 0.5 });
      expect(a.table).toBe('atlas-next');
      expect(a.inDomain && a.rows.map((r) => r.typology)).toEqual(['howe']);
      expect(() => useAtlas({ ...t, schema: 'other/9' })).toThrow(/schema/);
    } finally {
      useAtlas(t);
    }
  });

  it('builds the typologies the generator has with the studied geometry, and reads the others only', () => {
    expect(Object.entries(APP_SHAPE).filter(([, s]) => s).map(([k]) => k).sort()).toEqual(['howe', 'pratt', 'trapecial_howe', 'trapecial_pratt', 'triangular_howe', 'triangular_pratt', 'warren_v']);
  });
});
