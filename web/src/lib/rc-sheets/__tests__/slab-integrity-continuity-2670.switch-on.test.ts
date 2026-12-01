import { describe, it, expect } from 'vitest';
import { barPositions, integrityBars, type ExtraBarsPlan, type NewPackage } from '../slab-corner-integrity';
import type { SlabPackage } from '../slab-plan';
import type { SlabRow } from '../slab-row';

const mesh = { dia: 10, spacing: 0.2 };
const row = { adopted: { bottomX: mesh, bottomY: mesh, topX: { dia: 0, spacing: 0 }, topY: { dia: 0, spacing: 0 } } } as unknown as SlabRow;
const LAP = 0.4;
const span = (from: number, to: number, over: Partial<SlabPackage> = {}): SlabPackage => ({
  id: 's', mark: '1', layer: 'bottom', dir: 'x', kind: 'span', bars: mesh, count: 25, from, to,
  band: { from: 0, to: 5 }, shape: { pts: [[0, 0], [to - from, 0]], mandrel: 0.04, dia: 10 }, length: to - from, weight: 0,
  runs: [{ face: 'bottom', from, to }], panels: ['A'], reach: [], ...over,
});
const column = { x: 2.5, y: 2.5, b: 0.6, h: 0.6 };

function layOut(existing: SlabPackage[]) {
  const packages: SlabPackage[] = [...existing];
  const plan: ExtraBarsPlan = {
    panels: [{ key: 'A', name: 'A', rect: { x0: 0, x1: 5, y0: 0, y1: 5 }, h: 0.2, row, twoWay: true, ln: { x: 5, y: 5 }, edges: () => [] }],
    packages,
    add: (pk: NewPackage, bars?: number) => { packages.push({ ...pk, id: `n${packages.length}`, mark: '', count: bars ?? 1, length: pk.to - pk.from, weight: 0 }); },
    cover: 0.02, diameters: [8, 10, 12], mandrel: (d) => 0.004 * d, ldh: () => 0.15, anchorAt: (available) => ({ available, needed: 0.15, hook: true, ok: 0.15 <= available + 1e-9 }), lap: () => LAP,
  };
  const out = integrityBars(plan, { beams: [], columns: [column] }, 3, 0.05);
  return { packages, x: out.find((k) => k.dir === 'x')! };
}

const yBars = (over: Partial<SlabPackage> = {}) => span(0, 5, { dir: 'y', ...over });
const addedX = (packages: readonly SlabPackage[]) => packages.filter((pk) => pk.kind === 'integrity' && pk.dir === 'x');

describe('integrity bars continuous through a column core', () => {
  it('two runs that only butt past the core are not continuous', () => {
    const { packages, x } = layOut([span(0, 2.8), span(2.8, 5), yBars()]);
    expect(addedX(packages)).toHaveLength(1);
    expect(x.bars).toBeGreaterThanOrEqual(x.required);
  });

  it('a package whose strip holds the bar\'s line but has no bar on it does not continue it', () => {
    const { packages } = layOut([span(0, 2.8), span(2.4, 5, { bars: { dia: 10, spacing: 0.2 }, stagger: 0.1, count: 24 }), yBars()]);
    expect(addedX(packages)).toHaveLength(1);
  });

  it('runs lapped by a full lap on the same bar lines are continuous', () => {
    const { packages, x } = layOut([span(0, 2.8), span(2.8 - LAP, 5), yBars()]);
    expect(addedX(packages)).toHaveLength(0);
    expect(x.bars).toBe(3);
  });

  it('one run through the slab is continuous', () => {
    const { packages, x } = layOut([span(0, 5), yBars()]);
    expect(addedX(packages)).toHaveLength(0);
    expect(x.bars).toBe(barPositions(span(0, 5)).filter((v) => v >= 2.25 - 1e-9 && v <= 2.75 + 1e-9).length);
  });

  it('the count reported after adding bars is the count of the finished layout', () => {
    const { packages, x } = layOut([span(0, 2.5), span(2.5, 5), yBars()]);
    const added = addedX(packages);
    expect(added).toHaveLength(1);
    expect(x.bars).toBe(added[0]!.count);
  });
});
