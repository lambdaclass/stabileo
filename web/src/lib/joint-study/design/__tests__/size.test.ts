import { describe, expect, it } from 'vitest';
import { buildJoint } from '../../build';
import { templateStudy } from '../../scratch';
import type { EndPlateConnection } from '../../connections';
import type { FeCaseResult, FeCheck } from '../../../connection/fe/types';
import type { JointStudy } from '../../study';
import { designJoint } from '../size';
import { DEFAULT_PREFERENCES } from '../preferences';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };
const builds = (s: JointStudy) => 'input' in buildJoint(s);
const plateOf = (s: JointStudy) => s.connections.find((c) => c.kind === 'endPlate') as EndPlateConnection;

/** A joint whose bolts carry `load` shared among them, and whose end plate strains as the cube of how thin it is. */
function fake(load: number, limit?: (s: JointStudy) => number) {
  const seen: JointStudy[] = [];
  const analyse = async (s: JointStudy): Promise<FeCaseResult[]> => {
    seen.push(s);
    const c = plateOf(s);
    if (c.join.by !== 'bolts') throw new Error('bolted');
    const bolt = (load / (2 * c.join.rows)) / (0.0469 * c.join.d * c.join.d);
    const plate = 0.3 * (16 / c.plateT) ** 3;
    const checks: FeCheck[] = [
      { part: 'b00', kind: 'boltShear', demand: bolt, capacity: 1, ratio: bolt, decides: true },
      { part: 'endPlate', kind: 'plateStrain', demand: plate, capacity: 1, ratio: plate, decides: true },
    ];
    const factor = limit?.(s);
    return [{ id: 'C1', analysis: { loadFactor: 1, gaveWay: null } as never, checks, utilization: Math.max(bolt, plate), passes: bolt <= 1 && plate <= 1, detailingPasses: true, ...(factor !== undefined ? { limit: { factor, reached: true } } : {}), unbalancedForce: [0, 0, 0], unbalancedMoment: [0, 0, 0] }];
  };
  return { analyse, seen };
}

const start = () => templateStudy('beamColumn', 1, 'J', names, 'C1');

describe('a joint sized by analysis', () => {
  it('steps the bolts up until they are within the target, saying which check asked, and the plate used least down', async () => {
    const { analyse, seen } = fake(70);
    const out = await designJoint(start(), DEFAULT_PREFERENCES, { analyse, builds });
    expect(out.verdict).toBe('ok');
    const final = plateOf(out.study);
    if (final.join.by !== 'bolts') throw new Error('bolted');
    const share = (70 / (2 * final.join.rows)) / (0.0469 * final.join.d ** 2);
    expect(share).toBeLessThanOrEqual(0.9);
    const ups = out.rounds.flatMap((r) => r.changes).filter((c) => c.direction === 'up');
    expect(ups.length).toBeGreaterThan(0);
    expect(ups.every((c) => c.why?.kind === 'boltShear' && c.lever.path === 'join')).toBe(true);
    expect(out.rounds.at(-1)!.within || out.rounds.some((r) => r.within)).toBe(true);
    expect(DEFAULT_PREFERENCES.thicknesses).toContain(final.plateT);
    expect(seen.length).toBeLessThanOrEqual(10);
  });

  it('never leaves the stock: every bolt of a diameter and every plate of a thickness asked for', async () => {
    const prefs = { ...DEFAULT_PREFERENCES, diameters: [20], thicknesses: [12, 20] };
    const out = await designJoint(start(), prefs, { ...fake(40), builds });
    const c = plateOf(out.study);
    if (c.join.by !== 'bolts') throw new Error('bolted');
    expect(c.join.d).toBe(20);
    expect([12, 20]).toContain(c.plateT);
  });

  it('says what could not be made strong enough when the stock runs out', async () => {
    const out = await designJoint(start(), { ...DEFAULT_PREFERENCES, diameters: [16] }, { ...fake(5000), builds });
    expect(out.verdict).toBe('limit');
    expect(out.stuck.some((r) => r.kind === 'boltShear')).toBe(true);
  });

  it('holds a joint that strains to carrying 1/target of its forces before its limit', async () => {
    const { analyse } = fake(10, (s) => 0.95 * (plateOf(s).plateT / 16));
    const thin = start();
    const out = await designJoint({ ...thin, connections: thin.connections.map((c) => (c.kind === 'endPlate' ? { ...c, plateT: 12 } : c)) }, DEFAULT_PREFERENCES, { analyse, builds });
    expect(out.verdict).toBe('ok');
    expect(0.95 * (plateOf(out.study).plateT / 16)).toBeGreaterThanOrEqual(1 / 0.9 - 1e-9);
    expect(out.rounds.flatMap((r) => r.changes).some((c) => c.lever.path === 'plateT' && c.direction === 'up')).toBe(true);
  });

  it('stops when asked, and keeps the joint it had', async () => {
    let n = 0;
    const out = await designJoint(start(), DEFAULT_PREFERENCES, { ...fake(70), builds, stopped: () => n++ > 0 });
    expect(out.verdict).toBe('stopped');
  });

  it('refuses a joint that cannot be laid out', async () => {
    const out = await designJoint(start(), DEFAULT_PREFERENCES, { ...fake(10), builds: () => false });
    expect(out.verdict).toBe('unbuildable');
    expect(out.rounds).toEqual([]);
  });
});
