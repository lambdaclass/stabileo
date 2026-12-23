/**
 * The checks a joint is held to besides the strength of its parts: the concrete round the anchors
 * of a base (ACI 318 chapter 17), slip-critical bolts, fillets with their directional strength,
 * and the rules of detailing, which are reported apart and never make the joint's utilization.
 */
import { describe, expect, it } from 'vitest';
import { buildJoint } from '../build';
import { readStudy } from '../study';
import { templateStudy } from '../scratch';
import { analyzeJointFe } from '../../connection/fe/kernel';
import { isDetailing } from '../../connection/fe/types';
import { pretension, slipCritical } from '../../connection/fe/slip';
import { bolt } from '../../connection/fe/layout-kit';
import type { BasePlateConnection } from '../connections';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };
const fast = <T extends object>(s: T) => ({ ...s, quality: 'fast' as const, findLimit: false });

describe('slip-critical bolts', () => {
  it('are pretensioned to Table J.3.1 and held to φ·μ·Du·hf·Tb', () => {
    expect(pretension(20, 635e3)).toBe(142);
    expect(pretension(20, 895e3)).toBe(179);
    expect(pretension(20, 250e3)).toBeNull();
    const b = slipCritical(bolt('b', [0, 0, 0], [1, 0, 0], 20, 'A325'), 'A');
    expect(b.preload).toBe(142);
    expect(b.slip!.resistance).toBeCloseTo(0.3 * 1.13 * 142, 9);
    expect(b.slip!.duTb).toBeCloseTo(1.13 * 142, 9);
    const anchored = { ...bolt('a', [0, 0, 0], [1, 0, 0], 20, 'A325'), anchored: 0.3 };
    expect(slipCritical(anchored, 'B')).toBe(anchored);
  });

  it('give a joint a slip check for every bolt, which decides', () => {
    const study = fast(templateStudy('beamColumn', 1, 'J', names, 'C1'));
    const built = buildJoint({ ...study, connections: study.connections.map((c) => ({ ...c, slip: 'B' as const })) });
    if (!('input' in built)) throw new Error(built.blockedKey);
    expect(built.input.bolts!.every((b) => b.slip && b.preload! > 0)).toBe(true);
    const r = analyzeJointFe(built.input).cases[0]!;
    const slips = r.checks.filter((c) => c.kind === 'slip');
    expect(slips).toHaveLength(built.input.bolts!.length);
    expect(slips.every((c) => c.decides && c.capacity > 0)).toBe(true);
  }, 300_000);
});

describe('a base plate', () => {
  it('stands on a pedestal for its anchors’ checks, the block itself when there is one, at the concrete’s specified strength', () => {
    const base = fast(templateStudy('base', 1, 'J', names, 'C1'));
    const built = buildJoint(base);
    if (!('input' in built)) throw new Error(built.blockedKey);
    const p = built.input.foundation!.pedestal!;
    const c = base.connections.find((x) => x.kind === 'basePlate') as BasePlateConnection;
    expect(p.compressiveStrength).toBeCloseTo(c.concreteFc * 1000, 6);
    expect(p.depth).toBeCloseTo(0.6, 9);
    const none = buildJoint({ ...base, connections: base.connections.map((x) => (x.kind === 'basePlate' ? { ...x, pedestal: null } : x)) });
    if (!('input' in none)) throw new Error(none.blockedKey);
    expect(none.input.foundation!.pedestal ?? null).toBeNull();
    const block = fast(templateStudy('baseBlock', 1, 'J', names, 'C1'));
    const withBlock = buildJoint(block);
    if (!('input' in withBlock)) throw new Error(withBlock.blockedKey);
    const f = withBlock.input.foundation!;
    expect(f.pedestal!.length).toBeCloseTo(f.block!.length, 9);
    expect(f.pedestal!.compressiveStrength).toBeGreaterThan(f.block!.compressiveStrength);
  });

  it('has the concrete round its anchors checked when they are pulled, as chapter 17 of ACI 318 sets', () => {
    const base = fast(templateStudy('base', 1, 'J', names, 'C1'));
    const uplift = { ...base, cases: base.cases.map((c) => ({ ...c, forces: { ...c.forces, 1: [60, 0, 20, 0, 0, 0] as [number, number, number, number, number, number] } })) };
    const built = buildJoint(uplift);
    if (!('input' in built)) throw new Error(built.blockedKey);
    const r = analyzeJointFe(built.input).cases[0]!;
    const kinds = new Set(r.checks.map((c) => c.kind));
    for (const k of ['anchorBreakout', 'anchorPullout', 'anchorPryout'] as const) expect(kinds.has(k), k).toBe(true);
    const breakout = r.checks.find((c) => c.kind === 'anchorBreakout')!;
    expect(breakout.part).toBe('anchors');
    expect(breakout.demand).toBeGreaterThan(50);
    expect(breakout.capacity).toBeGreaterThan(0);
  }, 300_000);
});

describe('the rules of detailing', () => {
  it('are reported for the joint’s bolts and welds, apart from its utilization', () => {
    const study = fast(templateStudy('beamColumn', 1, 'J', names, 'C1'));
    const built = buildJoint(study);
    if (!('input' in built)) throw new Error(built.blockedKey);
    const r = analyzeJointFe(built.input).cases[0]!;
    const detailing = r.checks.filter((c) => isDetailing(c.kind));
    expect(detailing.length).toBeGreaterThan(10);
    expect(detailing.every((c) => !c.decides)).toBe(true);
    expect(typeof r.detailingPasses).toBe('boolean');
    expect(r.detailingPasses).toBe(detailing.every((c) => c.ratio <= 1 + 1e-9));
    const strength = r.checks.filter((c) => c.decides).reduce((m, c) => Math.max(m, c.ratio), 0);
    expect(r.utilization).toBeCloseTo(strength, 12);
  }, 300_000);
});

describe('fillets with their directional strength', () => {
  it('are asked of the engine when the study says so', () => {
    const study = fast(templateStudy('beamColumnWelded', 1, 'J', names, 'C1'));
    const plain = buildJoint(study), directional = buildJoint({ ...study, directionalWelds: true });
    if (!('input' in plain) || !('input' in directional)) throw new Error('not built');
    expect(plain.input.welds.criterion).toEqual({ elliptical: { transverse: 1 } });
    expect(directional.input.welds.criterion).toBe('aisc');
  });
});

describe('welds checked over segments of their seam', () => {
  it('are the engine\'s own way, and the peak at a point is asked for only when the study says so', () => {
    const study = fast(templateStudy('beamColumnWelded', 1, 'J', names, 'C1'));
    const segments = buildJoint(study), peak = buildJoint({ ...study, weldStress: 'peak' });
    if (!('input' in segments) || !('input' in peak)) throw new Error('not built');
    expect(segments.input.options?.weldStress).toBeUndefined();
    expect(peak.input.options?.weldStress).toBe('peak');
    expect(readStudy(JSON.parse(JSON.stringify({ ...study, weldStress: 'peak' })))?.weldStress).toBe('peak');
    expect(readStudy(JSON.parse(JSON.stringify({ ...study, weldStress: 'anything' })))?.weldStress).toBeUndefined();
  });

  it('report the most loaded segment of each side under the peak, and the weld is held to it', () => {
    const study = fast(templateStudy('beamColumnWelded', 1, 'J', names, 'C1'));
    const built = buildJoint(study);
    if (!('input' in built)) throw new Error('not built');
    const r = analyzeJointFe(built.input).cases[0]!;
    const welds = r.analysis.welds.filter((w) => (w.segmentUtilization ?? 0) > 0);
    expect(welds.length).toBeGreaterThan(0);
    for (const w of welds) {
      expect(w.segment! * 1000).toBeGreaterThanOrEqual(8 - 1e-9);
      expect(w.segment! * 1000).toBeLessThanOrEqual(50 + 1e-9);
      expect(w.segmentUtilization!).toBeLessThanOrEqual(w.peakUtilization! + 1e-12);
      expect(w.utilization).toBe(w.segmentUtilization);
      expect(w.critical!.length).toBeGreaterThan(0);
    }
    const stress = r.checks.filter((c) => c.kind === 'weldStress');
    expect(Math.max(...stress.map((c) => c.ratio))).toBeCloseTo(Math.max(...welds.map((w) => w.segmentUtilization!)), 6);
  }, 300_000);
});

describe('the anchors\' interaction', () => {
  it('asks the engine for the linear rule only when the base plate says so', () => {
    const study = fast(templateStudy('baseBlock', 1, 'J', names, 'C1'));
    const plate = study.connections.find((c) => c.kind === 'basePlate') as BasePlateConnection;
    const built = buildJoint(study), linear = buildJoint({ ...study, connections: study.connections.map((c) => (c === plate ? { ...plate, interaction: 'linear' as const } : c)) });
    if (!('input' in built) || !('input' in linear)) throw new Error('not built');
    expect(built.input.foundation?.pedestal?.interaction).toBeUndefined();
    expect(linear.input.foundation?.pedestal?.interaction).toBe('linear');
  });
});

describe('friction between plates', () => {
  it('is asked of the engine only when the study chooses a class of surface, and a joint is analysed with it', () => {
    const study = fast(templateStudy('beamColumn', 1, 'J', names, 'C1'));
    const free = buildJoint(study), held = buildJoint({ ...study, friction: 0.3 });
    if (!('input' in free) || !('input' in held)) throw new Error('not built');
    expect(free.input.options?.friction).toBeUndefined();
    expect(held.input.options?.friction).toBe(0.3);
    expect(readStudy(JSON.parse(JSON.stringify({ ...study, friction: 0.5 })))?.friction).toBe(0.5);
    expect(readStudy(JSON.parse(JSON.stringify({ ...study, friction: -1 })))?.friction).toBeUndefined();
    const r = analyzeJointFe(held.input).cases[0]!;
    expect(r.analysis.loadFactor).toBe(1);
  }, 300_000);
});
