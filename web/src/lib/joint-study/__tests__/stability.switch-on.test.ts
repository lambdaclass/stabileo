/**
 * The analyses of a joint besides its strength, run by the engine on joints of the catalogue: the
 * modes of buckling, the plates followed in their deflection, and the moment–rotation of a
 * connection with its classification.
 */
import { describe, expect, it } from 'vitest';
import { buildJoint } from '../build';
import { templateStudy, type JointTemplate } from '../scratch';
import { analyzeJointFe, buckleJointFe } from '../../connection/fe/kernel';
import { stiffnessCandidates, stiffnessInput, stiffnessOf, type StiffnessResult } from '../stiffness';
import type { JointStudy } from '../study';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };

function built(template: JointTemplate, patch: Partial<JointStudy> = {}) {
  const study = { ...templateStudy(template, 1, 'J', names, 'C1'), quality: 'fast' as const, findLimit: false, ...patch };
  const b = buildJoint(study);
  if (!('input' in b)) throw new Error(b.blockedKey);
  return { study, input: b.input };
}

function stiffness(template: JointTemplate): StiffnessResult {
  const { study, input } = built(template);
  const member = stiffnessCandidates(study, input)[0]!;
  const base = study.connections.some((c) => c.kind === 'basePlate' && c.member === member);
  const setting = { member, axis: 'y' as const, span: 6, braced: false };
  const made = stiffnessInput(input, setting)!;
  return stiffnessOf(input, setting, analyzeJointFe(made.input).cases[0]!, made.applied, base)!;
}

describe('the stiffness of a connection, found by the engine', () => {
  it('orders the joints of a beam on a column as their details do, each one followed to its limit', () => {
    const welded = stiffness('beamColumnWelded'), extended = stiffness('beamColumn'), flush = stiffness('beamColumnFlush');
    expect(welded.initial).toBeGreaterThan(extended.initial);
    expect(extended.initial).toBeGreaterThan(flush.initial);
    expect(extended.limit!).toBeGreaterThan(flush.limit!);
    for (const r of [welded, extended, flush]) {
      expect(r.limit).not.toBeNull();
      expect(r.curve.every((p, k) => k === 0 || p.moment > r.curve[k - 1]!.moment)).toBe(true);
      expect(r.curve.every((p, k) => k === 0 || p.rotation >= r.curve[k - 1]!.rotation)).toBe(true);
      expect(r.curve.at(-1)!.moment).toBeGreaterThan(0.85 * r.limit!);
      expect(r.secant).toBeLessThanOrEqual(r.initial * 1.001);
      expect(r.ratio).toBeGreaterThan(0.5);
      expect(r.base).toBe(false);
      expect(r.rigid).toBe(25);
    }
  }, 300_000);

  it('has nothing to measure in a beam on cleats, which carry its shear alone', () => {
    const { study, input } = built('beamColumnCleat');
    expect(stiffnessCandidates(study, input)).toEqual([]);
  });

  it('classifies a column on its base plate as a base', () => {
    const r = stiffness('base');
    expect(r.base).toBe(true);
    expect(r.rigid).toBe(30);
    expect(r.initial).toBeGreaterThan(0);
    expect(r.limit).not.toBeNull();
  }, 300_000);
});

describe('the buckling of a joint, found by the engine', () => {
  it('finds modes in order, with a shape on every plate, at a multiple that halves with twice the forces', () => {
    const { input } = built('beamColumnWelded');
    const once = buckleJointFe(input, 4);
    expect(once.cases).toHaveLength(input.cases.length);
    const modes = once.cases[0]!.modes;
    expect(modes.length).toBeGreaterThan(0);
    expect(modes.every((m, k) => Number.isFinite(m.factor) && m.factor > 1 && (k === 0 || m.factor >= modes[k - 1]!.factor))).toBe(true);
    const plates = once.cases[0]!.analysis.plates;
    expect(modes[0]!.plates.map((p) => p.length)).toEqual(plates.map((p) => p.nodes.length));
    const largest = Math.max(...modes[0]!.plates.flat().map((d) => Math.hypot(d[0], d[1], d[2])));
    expect(largest).toBeGreaterThan(0.99);
    const twice = buckleJointFe({ ...input, cases: input.cases.map((c) => ({ ...c, forces: c.forces.map((f) => ({ ...f, forces: f.forces.map((v) => 2 * v) as typeof f.forces })) })) }, 1);
    expect(twice.cases[0]!.modes[0]!.factor).toBeCloseTo(modes[0]!.factor / 2, 1);
  }, 300_000);
});

describe('plates followed in their deflection', () => {
  it('leave a stocky joint as the plain analysis finds it', () => {
    const plain = built('beamColumnWelded');
    const followed = built('beamColumnWelded', { analyses: { geometric: true } });
    expect(followed.input.options?.geometric).toBe(true);
    expect(plain.input.options?.geometric).toBeUndefined();
    const [a, b] = [analyzeJointFe(plain.input).cases[0]!, analyzeJointFe(followed.input).cases[0]!];
    expect(b.analysis.stop).toBe('completed');
    expect(Math.abs(b.utilization - a.utilization)).toBeLessThan(0.05 * a.utilization);
  }, 300_000);
});
