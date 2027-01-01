import { describe, it, expect } from 'vitest';
import { heldOnStaysAlone, missingData, pendingKind } from '../missing';
import type { SteelSheet } from '../sheet';

const member = (rows: unknown[], reasons: unknown[] = []) => ({ elementId: 1, rows, reasons, reasonKeys: [], ratio: 0.5, verdict: 'incomplete' });
const sheet = (members: unknown[]) => ({ groups: [{ members }] }) as unknown as SteelSheet;

describe('what the sheet could not check for want of project data', () => {
  it('counts each member once per thing to declare: the joint, the angle loading, second-order moments', () => {
    const s = sheet([
      member([{ status: 'unsupported', derivationMessages: [{ key: 'c301.notEvaluated', params: { reason: { key: 'c301.refuse.endsMissing', params: { ends: '#1 I' } } } }] }], [{ key: 'c301.refuse.endsMissing' }]),
      member([{ status: 'unsupported', derivationMessages: [{ key: 'ec3.notEvaluated', params: { reason: { key: 'ec3.refuse.netSection' } } }] }]),
      member([{ status: 'unsupported', derivationMessages: [{ key: 'a360.notEvaluated', params: { reason: { key: 'a360.refuse.e5Condition' } } }] }], [{ key: 'c301.refuse.firstOrderMoments' }]),
      member([{ status: 'ok', derivationMessages: [{ key: 'c301.refuse.endsMissing' }] }]),
      member([], [{ key: 'c301.notEvaluated', params: { reason: { key: 'c301.refuse.endRefused', params: { end: '#4 I', reason: { key: 'steel.tc.refuse.pitchMissing' } } } } }]),
      member([], [{ key: 'c301.notEvaluated', params: { reason: { key: 'c301.refuse.endRefused', params: { end: '#9 I', reason: { key: 'steel.tc.refuse.tube' } } } } }]),
      member([], [{ key: 'c301.notEvaluated', params: { reason: { key: 'c301.refuse.endRefused', params: { end: '#11 I', reason: { key: 'steel.tc.refuse.coldFormed' } } } } }]),
    ]);
    expect(missingData(s)).toEqual({ joints: 4, angles: 1, firstOrder: 1 });
  });

  it('says one reason per member: stays to design before second-order moments, and project data before either', () => {
    const kind = (...keys: string[]) => pendingKind({ rows: [], reasons: keys.map((key) => ({ key })) });
    const stays = 'steelSheet.reason.assumedStays', first = 'c301.refuse.firstOrderMoments';
    expect([kind(stays), kind(first, stays), kind(first), kind(stays, 'c301.refuse.endsMissing'), kind('steelSheet.reason.held')]).toEqual(['stays', 'stays', 'secondOrder', 'data', 'other']);
  });

  it('tells a member that waits on the stays alone from one that waits on them and something else', () => {
    const stays = { key: 'steelSheet.reason.assumedStays' }, first = { key: 'c301.refuse.firstOrderMoments' };
    expect([[stays], [stays, stays], [stays, first], [first], []].map((reasons) => heldOnStaysAlone({ rows: [], reasons }))).toEqual([true, true, false, false, false]);
    expect(heldOnStaysAlone({ reasons: [stays], rows: [{ status: 'unsupported', derivationMessages: [{ key: 'ec3.notEvaluated', params: { reason: { key: 'ec3.refuse.netSection' } } }] }] })).toBe(false);
    expect(heldOnStaysAlone({ reasons: [stays], rows: [{ status: 'ok', derivationMessages: [first] }] })).toBe(true);
  });

  it('has nothing to declare without a sheet', () => {
    expect(missingData(null)).toEqual({ joints: 0, angles: 0, firstOrder: 0 });
  });
});
