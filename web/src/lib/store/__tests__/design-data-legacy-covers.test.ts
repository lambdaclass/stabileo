import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../features', async (original) => ({ ...(await original<typeof import('../../features')>()), reinforcementSheets: () => false, unifiedPlates: () => false }));

import { historyStore, modelStore } from '../index';
import { designContextOptions, verifyOptions } from '../design-data';
import { coversUnderMinimum, defaultDesignData, LEGACY_DEFAULT_COVERS, minimumCover, tableCovers, withCirsocCovers } from '../../model/design-data';

describe('the design data covers in a build without the reinforcement sheets or the unified plates', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('reads the build as one without the table covers', () => {
    expect(tableCovers()).toBe(false);
  });

  it('states nothing: 25 mm for every kind', () => {
    expect(defaultDesignData().covers).toEqual({ beam: 0.025, column: 0.025, slab: 0.025, wall: 0.025, footing: 0.025 });
    expect(defaultDesignData().covers).toEqual(LEGACY_DEFAULT_COVERS);
    expect(designContextOptions().coverFor('beam')).toBe(0.025);
    expect(verifyOptions()).toEqual({ rebarFy: 420, cover: 0.025, columnCover: 0.025, stirrupDia: 8 });
  });

  it('a new footing takes the 25 mm default', () => {
    const id = modelStore.addFooting(modelStore.addNode(0, 0, 0));
    expect(modelStore.model.footings.get(id)!.cover).toBe(0.025);
  });

  it('keeps the fixed minimums by kind, exposure and bar', () => {
    expect(minimumCover('beam', 'interior', 25)).toBe(0.04);
    expect(minimumCover('slab', 'interior', 16)).toBe(0.02);
    expect(minimumCover('slab', 'exterior', 16)).toBe(0.04);
    expect(minimumCover('column', 'exterior', 20)).toBe(0.05);
    expect(minimumCover('footing', 'interior', 16)).toBe(0.075);
  });

  it('says the 25 mm defaults are under the minimum for beams, columns and footings, and the preset sets them all to it', () => {
    const d = defaultDesignData();
    expect(coversUnderMinimum(d).map((x) => x.kind)).toEqual(['beam', 'column', 'footing']);
    const p = withCirsocCovers(d);
    expect(p.covers).toEqual({ beam: 0.04, column: 0.04, slab: 0.02, wall: 0.02, footing: 0.075 });
    expect(coversUnderMinimum(p)).toEqual([]);
  });
});
