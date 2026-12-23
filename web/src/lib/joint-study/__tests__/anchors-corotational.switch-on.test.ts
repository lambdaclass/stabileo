/**
 * A column base on post-installed anchors breaks the concrete out at seven tenths of cast-in
 * headed ones, and a joint followed in its deflection can follow each plate in its own frame.
 */
import { describe, expect, it } from 'vitest';
import { buildJoint } from '../build';
import { templateStudy } from '../scratch';
import { analyzeJointFe } from '../../connection/fe/kernel';
import { readStudy, type JointStudy } from '../study';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };

describe('anchors set after the concrete', () => {
  it('are told to the engine and break the cone out at kc 7 instead of 10', () => {
    const base = { ...templateStudy('base', 1, 'J', names, 'C1'), quality: 'fast' as const, findLimit: false };
    const uplift: JointStudy = { ...base, cases: [{ ...base.cases[0]!, forces: { 1: [60, 0, 5, 0, 10, 0] } }] };
    const post: JointStudy = { ...uplift, connections: uplift.connections.map((c) => (c.kind === 'basePlate' ? { ...c, postInstalled: true } : c)) };
    const [a, b] = [buildJoint(uplift), buildJoint(post)];
    if (!('input' in a) || !('input' in b)) throw new Error('blocked');
    expect(a.input.foundation!.pedestal!.postInstalled).toBeUndefined();
    expect(b.input.foundation!.pedestal!.postInstalled).toBe(true);
    const breakout = (input: typeof a.input) => analyzeJointFe(input).cases[0]!.checks.find((c) => c.kind === 'anchorBreakout')!.capacity;
    expect(breakout(b.input) / breakout(a.input)).toBeCloseTo(0.7, 9);
  }, 300_000);
});

describe('plates followed in their own frames', () => {
  it('go to the engine only with the deflection followed, are read back, and the joint is analysed', () => {
    const s = { ...templateStudy('beamColumnWelded', 1, 'J', names, 'C1'), quality: 'fast' as const, findLimit: false };
    const followed: JointStudy = { ...s, analyses: { geometric: true, corotational: true } };
    const built = buildJoint(followed);
    if (!('input' in built)) throw new Error(built.blockedKey);
    expect(built.input.options?.geometric).toBe(true);
    expect(built.input.options?.corotational).toBe(true);
    const off = buildJoint({ ...s, analyses: { corotational: true } });
    if (!('input' in off)) throw new Error(off.blockedKey);
    expect(off.input.options?.corotational).toBeUndefined();
    expect(readStudy(JSON.parse(JSON.stringify(followed)))!.analyses).toEqual({ geometric: true, corotational: true });
    expect(readStudy(JSON.parse(JSON.stringify({ ...s, analyses: { corotational: true } })))!.analyses?.corotational).toBeUndefined();
    const r = analyzeJointFe(built.input).cases[0]!;
    expect(r.analysis.stop).toBe('completed');
  }, 300_000);
});
