import { describe, expect, it } from 'vitest';
import { buildJoint } from '../../build';
import { templateStudy } from '../../scratch';
import type { EndPlateConnection } from '../../connections';
import type { FeCaseResult, FeCheck } from '../../../connection/fe/types';
import type { JointStudy } from '../../study';
import { designJoint, type QuickRound } from '../size';
import { DEFAULT_PREFERENCES, readPreferences } from '../preferences';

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
    expect(seen.length).toBeLessThanOrEqual(16);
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

  it('brings an oversized joint down towards the floor, as far as the stock and the code let it, and says what stays under', async () => {
    const big = start();
    const oversized: JointStudy = { ...big, connections: big.connections.map((c) => (c.kind === 'endPlate' && c.join.by === 'bolts' ? { ...c, plateT: 25, join: { ...c.join, d: 24, rows: 4 } } : c)) };
    const out = await designJoint(oversized, { ...DEFAULT_PREFERENCES, floor: 0.7 }, { ...fake(10), builds });
    expect(out.verdict).toBe('ok');
    const c = plateOf(out.study);
    if (c.join.by !== 'bolts') throw new Error('bolted');
    expect(c.plateT).toBe(12);
    expect([c.join.d, c.join.rows]).toEqual([16, 1]);
    expect(out.utilization).toBeCloseTo(0.3 * (16 / 12) ** 3, 9);
    expect(out.low).toEqual([{ lever: { connection: c.id, path: 'join' }, why: 'least' }]);
    expect(out.rounds.flatMap((r) => r.changes).every((x) => x.direction === 'down')).toBe(true);
  });

  it('puts back a step that no longer holds and keeps what holds, so what it proposes passes every check', async () => {
    const { analyse, seen } = fake(10);
    const out = await designJoint(start(), { ...DEFAULT_PREFERENCES, floor: 0.9 }, { analyse, builds });
    expect(out.verdict).toBe('ok');
    const c = plateOf(out.study);
    expect(c.plateT).toBe(12);
    expect(0.3 * (16 / c.plateT) ** 3).toBeLessThanOrEqual(1);
    expect(seen.some((s) => plateOf(s).plateT === 10)).toBe(true);
    expect(out.low).toContainEqual({ lever: { connection: c.id, path: 'plateT' }, why: 'holds' });
    const last = out.rounds.filter((r) => r.within).at(-1)!;
    expect(last.utilization).toBeLessThanOrEqual(1);
  });

  it('puts back a step that breaks a rule of the code even when no strength check names it', async () => {
    const strict = fake(10);
    const analyse = async (s: JointStudy) => {
      const [r] = await strict.analyse(s);
      const c = plateOf(s);
      const spaced = c.join.by === 'bolts' && c.join.d >= 20;
      return [{ ...r!, passes: r!.passes && spaced, detailingPasses: spaced }];
    };
    const big = start();
    const at20: JointStudy = { ...big, connections: big.connections.map((x) => (x.kind === 'endPlate' && x.join.by === 'bolts' ? { ...x, join: { ...x.join, d: 20 } } : x)) };
    const out = await designJoint(at20, { ...DEFAULT_PREFERENCES, floor: 0.9 }, { analyse, builds });
    const c = plateOf(out.study);
    if (c.join.by !== 'bolts') throw new Error('bolted');
    expect(out.verdict).toBe('ok');
    expect(c.join.d).toBe(20);
  });

  it('keeps the floor no higher than the target, and reads a missing one as its default', () => {
    expect(readPreferences({ target: 0.8, floor: 0.95 }).floor).toBe(0.7);
    expect(readPreferences({ target: 0.6 }).floor).toBe(0.6);
    expect(readPreferences({ floor: 0.5 }).floor).toBe(0.5);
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

  it('brings each connection into the stock on its own, and reports the size one cannot take', async () => {
    const cross = templateStudy('beamColumnCross', 1, 'J', names, 'C1');
    const small: JointStudy = { ...cross, connections: cross.connections.map((c) => (c.kind === 'endPlate' && c.join.by === 'bolts' ? { ...c, join: { ...c.join, d: 12 } } : c)) };
    const second = small.connections.filter((c) => c.kind === 'endPlate')[1]!.id;
    const fitsOnly12 = (st: JointStudy) => builds(st) && st.connections.every((c) => c.id !== second || (c.kind === 'endPlate' && c.join.by === 'bolts' && c.join.d === 12));
    const analyse = async (st: JointStudy): Promise<FeCaseResult[]> => [{ id: 'C1', analysis: { loadFactor: 1, gaveWay: null } as never, utilization: 0.5, passes: true, detailingPasses: true, unbalancedForce: [0, 0, 0], unbalancedMoment: [0, 0, 0], checks: st.connections.flatMap((c): FeCheck[] => (c.kind === 'endPlate' ? [{ part: `b00~${c.member}`, kind: 'boltShear', demand: 0.5, capacity: 1, ratio: 0.5, decides: true }] : [])) }];
    const out = await designJoint(small, { ...DEFAULT_PREFERENCES, floor: 0 }, { analyse, builds: fitsOnly12 });
    const plates = out.study.connections.filter((c): c is EndPlateConnection => c.kind === 'endPlate');
    expect(plates.map((c) => (c.join.by === 'bolts' ? c.join.d : 0))).toEqual([16, 12]);
    expect(out.unmet).toContainEqual({ lever: { connection: second, path: 'join' }, rule: 'stock' });
  });

  it('gives a bolt group the two bolts the code asks for where they fit, and reports one where they do not', async () => {
    const base = templateStudy('beamColumnCleat', 1, 'J', names, 'C1');
    const single: JointStudy = { ...base, connections: base.connections.map((c) => (c.kind === 'cleat' && c.memberJoin.by === 'bolts' ? { ...c, memberJoin: { ...c.memberJoin, rows: 1 } } : c)) };
    const cleatOf = (st: JointStudy) => st.connections.find((c) => c.kind === 'cleat')!;
    const rowsOf = (st: JointStudy) => { const c = cleatOf(st); return c.kind === 'cleat' && c.memberJoin.by === 'bolts' ? c.memberJoin.rows : 0; };
    const quiet = async (): Promise<FeCaseResult[]> => [{ id: 'C1', analysis: { loadFactor: 1, gaveWay: null } as never, checks: [], utilization: 0.3, passes: true, detailingPasses: true, unbalancedForce: [0, 0, 0], unbalancedMoment: [0, 0, 0] }];
    const raised = await designJoint(single, { ...DEFAULT_PREFERENCES, floor: 0 }, { analyse: quiet, builds });
    expect(rowsOf(raised.study)).toBeGreaterThanOrEqual(2);
    expect(raised.unmet?.some((u) => u.rule === 'fewestBolts')).toBe(false);
    const cramped = await designJoint(single, { ...DEFAULT_PREFERENCES, floor: 0 }, { analyse: quiet, builds: (st) => builds(st) && rowsOf(st) <= 1 });
    expect(rowsOf(cramped.study)).toBe(1);
    expect(cramped.unmet).toContainEqual({ lever: { connection: cleatOf(single).id, path: 'memberJoin' }, rule: 'fewestBolts' });
  });

  it('says when the joint does not hold and its analysis names no part a size could mend', async () => {
    const analyse = async (): Promise<FeCaseResult[]> => [{ id: 'C1', analysis: { loadFactor: 0, gaveWay: null } as never, checks: [], utilization: 1e6, passes: false, detailingPasses: true, unbalancedForce: [0, 0, 0], unbalancedMoment: [0, 0, 0] }];
    const out = await designJoint(start(), DEFAULT_PREFERENCES, { analyse, builds });
    expect(out.verdict).toBe('unclear');
    expect(out.stuck).toEqual([]);
  });

  it('analyses a step down from the most loaded combination and may stop at the first that does not hold; a step up sees them all', async () => {
    const base = fake(10);
    const seen: { quick: boolean; first: readonly string[] }[] = [];
    const analyse = async (st: JointStudy, quick?: QuickRound) => {
      const [r] = await base.analyse(st);
      const light = { ...r!, id: 'C2', utilization: r!.utilization / 2, checks: r!.checks.map((k) => ({ ...k, ratio: k.ratio / 2 })) };
      seen.push({ quick: !!quick, first: quick?.first ?? [] });
      const all = [r!, light];
      if (!quick) return all;
      const ordered = [...all].sort((a, b) => quick.first.indexOf(a.id) - quick.first.indexOf(b.id));
      return quick.holds(ordered[0]!) ? ordered : [ordered[0]!];
    };
    const out = await designJoint(start(), { ...DEFAULT_PREFERENCES, floor: 0.9 }, { analyse, builds });
    expect(out.verdict).toBe('ok');
    expect(seen[0]!.quick).toBe(false);
    const quick = seen.filter((x) => x.quick);
    expect(quick.length).toBeGreaterThan(0);
    expect(quick.every((x) => x.first[0] === 'C1')).toBe(true);
    expect(0.3 * (16 / plateOf(out.study).plateT) ** 3).toBeLessThanOrEqual(1);
  });
});

