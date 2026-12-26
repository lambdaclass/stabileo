import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { AiLedgerEntry } from '../../api/ai';
import { receivedTokens } from '../received-tokens';

type Move = { kind: AiLedgerEntry['kind']; amount: number };

function ledger(moves: readonly Move[], start = 0): AiLedgerEntry[] {
  let balance = start;
  return moves.map(({ kind, amount }, i) => ({
    id: `e${i}`, kind, amount_micros: amount, balance_after_micros: (balance += amount), ai_request_id: null, inserted_at: '2026-12-26T12:00:00Z',
  })).reverse();
}

const grant = (tokens: number): Move => ({ kind: 'admin_grant', amount: tokens * 10_000 });
const use = (tokens: number): Move => ({ kind: 'usage', amount: -tokens * 10_000 });

const move = fc.oneof(
  fc.integer({ min: -300, max: 500 }).filter((n) => n !== 0).map(grant),
  fc.integer({ min: 1, max: 200 }).map(use),
  fc.constantFrom<AiLedgerEntry['kind']>('signup_grant', 'purchase', 'subscription_grant').chain((kind) => fc.integer({ min: 1, max: 500 }).map((n) => ({ kind, amount: n * 10_000 }))),
  fc.integer({ min: 1, max: 100 }).map((n): Move => ({ kind: 'refund', amount: -n * 10_000 })),
);
const moves = fc.array(move, { maxLength: 40 });

describe('the tokens a person was given and does not know of', () => {
  it('says what the team granted', () => {
    expect(receivedTokens(ledger([grant(500)]), null)).toEqual({ micros: 5_000_000, grantId: 'e0' });
  });

  it('adds up several grants and takes corrections off', () => {
    expect(receivedTokens(ledger([grant(500), grant(100)]), null)?.micros).toBe(6_000_000);
    expect(receivedTokens(ledger([grant(5000), grant(-4500)]), null)?.micros).toBe(5_000_000);
    expect(receivedTokens(ledger([grant(500), grant(-500)]), null)).toBeNull();
  });

  it('tells of a grant made after a correction of tokens already seen', () => {
    expect(receivedTokens(ledger([grant(500), grant(-500), grant(200)]), 'e0')?.micros).toBe(2_000_000);
    expect(receivedTokens(ledger([grant(500), grant(-400)]), 'e0')).toBeNull();
  });

  it('stays quiet once they were used, and speaks of a later grant alone', () => {
    expect(receivedTokens(ledger([grant(500), use(1)]), null)).toBeNull();
    expect(receivedTokens(ledger([grant(500), use(1), grant(200)]), null)?.micros).toBe(2_000_000);
  });

  it('leaves out what the person bought or got on signing up', () => {
    expect(receivedTokens(ledger([{ kind: 'signup_grant', amount: 500_000 }, { kind: 'purchase', amount: 5_000_000 }]), null)).toBeNull();
  });

  it('offers nothing to try while the balance is spent, or when it rounds to zero tokens', () => {
    expect(receivedTokens(ledger([grant(5)], -200_000), null)).toBeNull();
    expect(receivedTokens(ledger([{ kind: 'admin_grant', amount: 900 }]), null)).toBeNull();
    expect(receivedTokens([], null)).toBeNull();
  });

  it('for any ledger: only a positive amount, never more than was granted since the last use, nor less than its net', () => {
    fc.assert(fc.property(moves, (ms) => {
      const got = receivedTokens(ledger(ms), null);
      const since = ms.slice(ms.findLastIndex((m) => m.kind === 'usage') + 1).filter((m) => m.kind === 'admin_grant');
      const net = since.reduce((sum, m) => sum + m.amount, 0);
      if (got) {
        expect(got.micros).toBeGreaterThan(0);
        expect(got.micros).toBeGreaterThanOrEqual(net);
        expect(got.micros).toBeLessThanOrEqual(since.reduce((sum, m) => sum + Math.max(0, m.amount), 0));
        expect(got.micros).toBeGreaterThanOrEqual(since.at(-1)!.amount);
      } else {
        expect(net <= 0 || ledger(ms)[0].balance_after_micros <= 0).toBe(true);
      }
    }));
  });

  it('for any ledger: what was seen is not told again, and the next grant is told whole', () => {
    fc.assert(fc.property(moves, fc.integer({ min: 1, max: 500 }), (ms, next) => {
      const got = receivedTokens(ledger(ms), null);
      fc.pre(got !== null);
      expect(receivedTokens(ledger(ms), got!.grantId)).toBeNull();
      expect(receivedTokens(ledger([...ms, grant(next)]), got!.grantId)?.micros).toBe(next * 10_000);
      expect(receivedTokens(ledger([...ms, use(1)]), null)).toBeNull();
    }));
  });
});
