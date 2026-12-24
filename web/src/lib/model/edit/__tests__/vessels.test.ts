import { describe, expect, it } from 'vitest';
import { contentsPressure, VESSEL_DEFAULTS, VESSEL_KINDS, vesselFragment, vesselGeometry, type VesselKind } from '../vessels';
import { shellLoadForces } from '../../../engine/shell-load-integration';
import type { Fragment } from '../fragment';

const names = { contents: 'F', columnSection: 'C' };
const build = (kind: VesselKind, over: Record<string, number | string> = {}) => {
  const v = vesselGeometry(kind, { ...VESSEL_DEFAULTS[kind], ...over });
  if (!v) throw new Error(kind);
  return { v, f: vesselFragment(v, names) };
};

function contentsForce(f: Fragment): { fz: number; radial: number; fx: number; fy: number } {
  const at = new Map(f.nodes.map((n) => [n.id, { x: n.x, y: n.y, z: n.z }]));
  let fz = 0, radial = 0, fx = 0, fy = 0;
  for (const l of f.loads) {
    const d = l.data as { quadId: number; on?: 'plate'; qNodes: number[] };
    const cell = d.on === 'plate' ? f.plates.find((p) => p.id === d.quadId)! : f.quads.find((q) => q.id === d.quadId)!;
    const pts = cell.nodes.map((id) => at.get(id)!);
    const r = shellLoadForces(d.on === 'plate' ? 'plate' : 'quad', pts, { q: 0, frame: 'local', qNodes: d.qNodes })!;
    r.forces.forEach((F, k) => {
      const { x, y } = pts[k]!; const h = Math.hypot(x, y);
      fz += F[2]; fx += F[0]; fy += F[1];
      if (h > 1e-9) radial += (F[0] * x + F[1] * y) / h;
    });
  }
  return { fz, radial, fx, fy };
}

describe('vessels', () => {
  it.each(VESSEL_KINDS)('%s builds a welded fragment of curved shells, each plane', (kind) => {
    const { f } = build(kind);
    expect(f.quads.length + f.plates.length).toBeGreaterThan(0);
    expect(f.quads.every((q) => (q as { curved?: boolean }).curved)).toBe(true);
    const keys = new Set(f.nodes.map((n) => [n.x, n.y, n.z].map((c) => c.toFixed(6)).join(',')));
    expect(keys.size).toBe(f.nodes.length);
    expect(f.supports.length).toBeGreaterThan(0);
    const used = new Set([...f.quads.flatMap((q) => q.nodes), ...f.plates.flatMap((p) => p.nodes), ...f.elements.flatMap((e) => [e.nodeI, e.nodeJ])]);
    expect(f.nodes.every((n) => used.has(n.id))).toBe(true);
  });

  it('a ground tank wall takes γ·π·R·h² outward and nothing vertical', () => {
    const { f } = build('groundTank', { around: 64, along: 20 });
    const { fz, radial, fx, fy } = contentsForce(f);
    const expected = 10 * Math.PI * 6 * 4.5 ** 2;
    expect(radial).toBeGreaterThan(expected * 0.98);
    expect(radial).toBeLessThan(expected * 1.01);
    expect(Math.abs(fz)).toBeLessThan(1e-6 * expected);
    expect(Math.hypot(fx, fy)).toBeLessThan(1e-6 * expected);
    expect(f.loadCases).toEqual([expect.objectContaining({ type: 'F' })]);
  });

  it('an elevated tank carries the weight of the water it holds', () => {
    const p = VESSEL_DEFAULTS.elevatedTank as Record<string, number>;
    const { f } = build('elevatedTank', { around: 64 });
    const rs = p.shaftRadius, R = p.radius, hc = p.coneHeight, sag = p.bottomRise, depth = p.fill - hc;
    const volume = (Math.PI * sag * (3 * rs * rs + sag * sag)) / 6 + (Math.PI * hc * (rs * rs + rs * R + R * R)) / 3 + Math.PI * R * R * depth;
    const { fz, fx, fy } = contentsForce(f);
    expect(-fz / (10 * volume)).toBeGreaterThan(0.97);
    expect(-fz / (10 * volume)).toBeLessThan(1.01);
    expect(Math.hypot(fx, fy)).toBeLessThan(1e-6 * 10 * volume);
  });

  it('a sphere on legs carries the weight of its liquid cap', () => {
    const { f } = build('sphereTank', { around: 64, along: 32 });
    const R = 6, h = 9, volume = (Math.PI * h * h * (3 * R - h)) / 3;
    const { fz } = contentsForce(f);
    expect(-fz / (10 * volume)).toBeGreaterThan(0.97);
    expect(-fz / (10 * volume)).toBeLessThan(1.01);
    expect(f.elements.some((e) => e.type === 'truss')).toBe(true);
  });

  it("a silo's wall pressure follows Janssen and the hopper's is the vertical stress on its slope", () => {
    const { v } = build('silo');
    const c = v.contents!;
    if (c.kind !== 'granular') throw new Error('granular');
    const k = 1.1 * (1 - Math.sin(Math.PI / 6)), z0 = 3.5 / (2 * k * 0.4);
    expect(contentsPressure(c, c.transition)).toBeCloseTo(k * 8 * z0 * (1 - Math.exp(-14 / z0)), 6);
    expect(contentsPressure(c, c.transition - 1e-9)).toBeGreaterThan(contentsPressure(c, c.transition));
    expect(contentsPressure(c, c.top)).toBe(0);
  });

  it('a barrel shell rests on diaphragms at both ends and one fixed point', () => {
    const { f } = build('barrelShell');
    expect(f.supports.filter((s) => s.type === 'custom3d')).toHaveLength(2 * 13 - 1);
    expect(f.supports.filter((s) => s.type === 'pinned3d')).toHaveLength(1);
    expect(f.loads).toEqual([]);
  });

  it('an umbrella has a horizontal edge and a fixed column, its warped cells split in two', () => {
    const { f } = build('umbrella');
    expect(f.quads).toHaveLength(0);
    expect(f.plates).toHaveLength(4 * 6 * 6 * 2);
    const edge = f.nodes.filter((n) => Math.abs(Math.abs(n.x) - 5) < 1e-9);
    expect(edge.every((n) => Math.abs(n.z - 5) < 1e-9)).toBe(true);
    expect(f.elements).toHaveLength(1);
    expect(f.supports).toEqual([expect.objectContaining({ type: 'fixed3d' })]);
  });

  it('refuses parameters it cannot build', () => {
    expect(vesselGeometry('sphereTank', { ...VESSEL_DEFAULTS.sphereTank, legHeight: 3 })).toBeNull();
    expect(vesselGeometry('silo', { ...VESSEL_DEFAULTS.silo, outletRadius: 9 })).toBeNull();
    expect(vesselGeometry('groundTank', { ...VESSEL_DEFAULTS.groundTank, radius: -1 })).toBeNull();
  });
});
