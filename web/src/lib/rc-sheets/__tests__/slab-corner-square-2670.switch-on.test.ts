import { describe, it, expect } from 'vitest';
import { meshArea } from '../bars';
import { cornerBars, cornerCheck, stripCheck, type ExtraBarsPlan, type NewPackage } from '../slab-corner-integrity';
import type { PlanSupport, SlabPackage } from '../slab-plan';
import type { SlabRow } from '../slab-row';

const mesh = { dia: 8, spacing: 0.2 };
const row = {
  adopted: { bottomX: mesh, bottomY: mesh, topX: { dia: 0, spacing: 0 }, topY: { dia: 0, spacing: 0 } },
  faces: { bottomX: { asReq: 0, sMax: 0.25 }, bottomY: { asReq: 0, sMax: 0.25 } },
} as unknown as SlabRow;
const required = meshArea(mesh);
const edge = (d: 'x' | 'y', end: 'lo' | 'hi'): PlanSupport[] => [{ id: `${d}${end}`, dir: d, at: end === 'lo' ? 0 : 5, from: 0, to: 5, kind: 'beam', half: 0.1, below: 'A' }];
const top = (over: Partial<SlabPackage>): SlabPackage => ({
  id: 't', mark: '1', layer: 'top', dir: 'x', kind: 'support', bars: { dia: 12, spacing: 0.2 }, count: 25, from: 0, to: 5,
  band: { from: 0, to: 5 }, shape: { pts: [[0, 0], [5, 0]], mandrel: 0.05, dia: 12 }, length: 5, weight: 0,
  runs: [{ face: 'top', from: 0, to: 5 }], panels: ['A'], reach: [], ...over,
});

function layOut(existing: SlabPackage[]) {
  const packages: SlabPackage[] = [...existing];
  const plan: ExtraBarsPlan = {
    panels: [{ key: 'A', name: 'A', rect: { x0: 0, x1: 5, y0: 0, y1: 5 }, h: 0.15, row, twoWay: true, ln: { x: 4.8, y: 4.8 }, edges: edge }],
    packages,
    add: (pk: NewPackage) => { packages.push({ ...pk, id: `n${packages.length}`, mark: '', count: Math.floor((pk.band.to - pk.band.from) / pk.bars.spacing) + 1, length: pk.to - pk.from, weight: 0 }); },
    cover: 0.02, diameters: [8, 10, 12], mandrel: (d) => 0.004 * d, ldh: () => 0.15, anchorAt: (available) => ({ available, needed: 0.15, hook: true, ok: 0.15 <= available + 1e-9 }), lap: () => 0.4,
  };
  cornerBars(plan, { side: 0.2, faces: ['top'] });
  return packages;
}

const topXAt = (packages: readonly SlabPackage[], along: number, across: number) => stripCheck(packages, 'top', 'x', along, across, 'A', required, 0.25);
const cornerAdded = (packages: readonly SlabPackage[]) => packages.some((pk) => pk.kind === 'corner' && pk.layer === 'top' && pk.dir === 'x' && pk.from < 0.6 && pk.band.from < 0.6);

describe('top corner bars over the whole corner square', () => {
  it('a top package whose run ends just past the square\'s middle leaves its outer half bare', () => {
    const packages = layOut([top({ to: 0.65, runs: [{ face: 'top', from: 0, to: 0.65 }] })]);
    expect(cornerAdded(packages)).toBe(true);
    expect(topXAt(packages, 0.9, 0.6).provided).toBeGreaterThanOrEqual(required - 1e-9);
  });

  it('a top package whose strip ends just past the square\'s middle leaves its far side bare', () => {
    const packages = layOut([top({ band: { from: 0, to: 0.65 }, count: 4 })]);
    expect(cornerAdded(packages)).toBe(true);
    expect(topXAt(packages, 0.6, 0.9).provided).toBeGreaterThanOrEqual(required - 1e-9);
  });

  it('a top package over the whole square needs no corner bars', () => {
    const packages = layOut([top({})]);
    expect(cornerAdded(packages)).toBe(false);
  });

  it('a top package whose run ends at the square\'s far side needs no corner bars', () => {
    const packages = layOut([top({ to: 1.1, runs: [{ face: 'top', from: 0, to: 1.1 }] })]);
    expect(cornerAdded(packages)).toBe(false);
  });

  it('with no top bars at all the corner bars cover the square', () => {
    const packages = layOut([]);
    expect(cornerAdded(packages)).toBe(true);
    for (const [u, v] of [[0.2, 0.2], [0.9, 0.9], [0.2, 0.9], [0.9, 0.2]] as const) expect(topXAt(packages, u, v).provided).toBeGreaterThanOrEqual(required - 1e-9);
  });
});

describe('a corner square with no room past the cover', () => {
  const checksWith = (cover: number) => {
    const packages: SlabPackage[] = [top({})];
    const plan: ExtraBarsPlan = {
      panels: [{ key: 'A', name: 'A', rect: { x0: 0, x1: 5, y0: 0, y1: 5 }, h: 0.15, row, twoWay: true, ln: { x: 0.1, y: 0.1 }, edges: edge }],
      packages,
      add: (pk: NewPackage) => { packages.push({ ...pk, id: `n${packages.length}`, mark: '', count: 1, length: pk.to - pk.from, weight: 0 }); },
      cover, diameters: [8, 10, 12], mandrel: (d) => 0.004 * d, ldh: () => 0.15, anchorAt: (available) => ({ available, needed: 0.15, hook: true, ok: true }), lap: () => 0.4,
    };
    const samples = cornerBars(plan, { side: 0.2, faces: ['top'] });
    return samples.map((x) => cornerCheck(packages, x));
  };

  it('fails the corner check when the cover reaches past the square\'s far side, even over a full top mesh', () => {
    const checks = checksWith(0.2);
    expect(checks.length).toBe(8);
    expect(checks.every((c) => !c.ok && c.provided === 0)).toBe(true);
  });

  it('fails it when the cover ends exactly at the far side', () => {
    const checks = checksWith(0.15);
    expect(checks.length).toBe(8);
    expect(checks.every((c) => !c.ok)).toBe(true);
  });

  it('checks the steel when the cover leaves the square an interior', () => {
    const checks = checksWith(0.14);
    expect(checks.length).toBeGreaterThan(0);
    expect(checks.every((c) => c.ok && c.provided >= required - 1e-9)).toBe(true);
  });
});
