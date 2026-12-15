import { describe, it, expect, vi } from 'vitest';

vi.mock('../../features', async (original) => ({ ...(await original<typeof import('../../features')>()), reinforcementSheets: () => true, unifiedPlates: () => false }));

import { coversUnderMinimum, defaultDesignData, minimumCover, minimumCoverFor, tableCoverFor, type ProjectDesignData } from '../../model/design-data';
import { slabMeshBars } from '../../model/reinforcement-bars';

const withBars = (long: number[], slab?: number[]): ProjectDesignData => {
  const d = defaultDesignData();
  return { ...d, longDiametersMm: long, ...(slab ? { slabDiametersMm: slab } : {}), covers: { ...d.covers, slab: 0.025 }, exposure: { ...d.exposure, slab: 'interior' } };
};
const at = (d: ProjectDesignData, kind: 'slab' | 'beam', db: number) => minimumCover(kind, d.exposure[kind], db, { stirrupMm: d.stirrupDiaMm, control: d.executionControl !== false });

describe('the design data panel reads a slab\'s minimum cover from the mesh bars the sheets design it with', () => {
  it('does not flag a 25 mm slab cover when the project lists Ø32 beam and column bars', () => {
    const d = withBars([12, 16, 20, 25, 32]);
    expect(minimumCoverFor(d, 'slab')).toBe(at(d, 'slab', Math.max(...slabMeshBars(d))));
    expect(minimumCoverFor(d, 'slab')).toBeLessThan(at(d, 'slab', 32));
    expect(coversUnderMinimum(d).map((x) => x.kind)).not.toContain('slab');
  });

  it('agrees with the sheets\' table reading of the slab', () => {
    const d = withBars([12, 16, 20, 25, 32]);
    expect(minimumCoverFor(d, 'slab')).toBeLessThanOrEqual(tableCoverFor(d, 'slab') + 1e-12);
    expect(slabMeshBars(d)).toEqual([8, 10, 12, 16]);
  });

  it('follows the slab list the project states, out-of-range bars ignored as the sheets ignore them', () => {
    expect(minimumCoverFor(withBars([32], [8, 10]), 'slab')).toBe(at(withBars([32]), 'slab', 10));
    expect(slabMeshBars({ slabDiametersMm: [20, 10, 8] })).toEqual([8, 10]);
  });

  it('beams still read the project\'s long bars', () => {
    const d = withBars([12, 16, 20, 25, 32]);
    expect(minimumCoverFor(d, 'beam')).toBe(at(d, 'beam', 32));
  });
});
