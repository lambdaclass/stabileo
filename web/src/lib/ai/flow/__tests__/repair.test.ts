import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import '../../../store/index';
import { callsForChange, isSteelItem, type SeniorItem, type SeniorReview } from '../../../review/senior-review';
import type { Scope } from '../../capabilities/choose-scope';
import { goesOn, MAX_ROUNDS, nextMove, repairPrompt, repairSpec, SAG, signature, type Repair } from '../repair';

const item = (key: string, status: SeniorItem['status'] = 'fail', elementIds: number[] = [1]): SeniorItem => ({ key, status, title: key, elementIds });
const review = (items: SeniorItem[]): SeniorReview => ({ items, steelKg: null, planAreaM2: null });
const fresh = (over: Partial<Repair> = {}): Repair => ({ way: 'adapt', asked: [], rounds: 0, sized: false, ...over });

const anyItem = fc.record({
  key: fc.constantFrom('deflection', 'footbridge-sag', 'lateral', 'uncombined', 'uplift', 'sanity-x-3', 'concrete-fails-0', 'steel-g1', 'steel-g2', 'steel-light', 'weight'),
  status: fc.constantFrom<SeniorItem['status']>('fail', 'warn', 'pending', 'info', 'ok'),
  title: fc.constantFrom('a', 'b'),
  elementIds: fc.array(fc.nat(9), { maxLength: 4 }),
});

describe('what a correction does next', () => {
  it('changes the model before sizing its profiles, and leaves sag to the profiles first', () => {
    const r = review([item('deflection'), item('lateral', 'warn'), item('steel-g1')]);
    expect(nextMove(fresh(), r, {}, true)).toMatchObject({ do: 'ai', items: [{ key: 'lateral' }] });
    expect(nextMove(fresh(), review([item('deflection'), item('steel-g1')]), {}, true)).toEqual({ do: 'steel' });
  });

  it('gives the AI what the steel sheet could not solve, and all of it where there is no sheet', () => {
    const r = review([item('deflection'), item('steel-g1')]);
    for (const move of [nextMove(fresh({ sized: true }), r, {}, true), nextMove(fresh(), r, {}, false)]) expect(move).toMatchObject({ do: 'ai', items: [{ key: 'deflection' }, { key: 'steel-g1' }] });
  });

  it('counts the AI\'s own readings once, with the first request', () => {
    expect(nextMove(fresh(), review([]), { readings: ['a reading'] }, true)).toEqual({ do: 'ai', items: [], extra: ['a reading'] });
    expect(nextMove(fresh({ rounds: 1 }), review([]), { readings: ['a reading'] }, true)).toEqual({ do: 'end' });
  });

  it('keeps the building\'s own incidences open for as long as it has them', () => {
    expect(nextMove(fresh({ rounds: 1 }), review([]), { issues: ['no slab on level 2'] }, true)).toMatchObject({ do: 'ai', extra: ['no slab on level 2'] });
    expect(nextMove(fresh({ rounds: 1, asked: [signature([], ['no slab on level 2'])] }), review([]), { issues: ['no slab on level 2'] }, true)).toEqual({ do: 'end' });
  });

  it('knows a finding again by its members, whatever its number in the list', () => {
    expect(signature([item('sanity-x-3'), item('uplift')], [])).toBe(signature([item('uplift'), item('sanity-x-8')], []));
    expect(signature([item('sanity-x-3')], [])).not.toBe(signature([item('sanity-x-3', 'fail', [1, 2])], []));
  });

  it('never lists profiles to correct and says to leave them as they are', () => {
    const said = (o: { sized: boolean; profiles?: boolean }) => repairPrompt('modify', ['x'], o);
    expect(said({ sized: false, profiles: true })).toMatch(/Give the steel members listed a section that verifies/);
    expect(said({ sized: false, profiles: true })).not.toMatch(/do not change them/);
    expect(said({ sized: false })).toMatch(/do not change them/);
    expect(said({ sized: true, profiles: true })).toMatch(/already sized/);
  });

  it('runs the steel sheet again only while it ran out of rounds and leaves fewer members failing', () => {
    expect(goesOn({}, { how: 'more', failing: 4 })).toBe(true);
    expect(goesOn({ failing: 4 }, { how: 'more', failing: 3 })).toBe(true);
    for (const n of [4, 5]) expect(goesOn({ failing: 4 }, { how: 'more', failing: n })).toBe(false);
    for (const how of ['done', 'failed']) expect(goesOn({}, { how, failing: 1 })).toBe(false);
  });

  it('ends for any answers, asks the AI at most three times and never leaves a finding without having been tried', () => {
    fc.assert(fc.property(fc.array(fc.array(anyItem, { maxLength: 6 }), { minLength: 1, maxLength: 12 }), fc.boolean(), (reviews, sheet) => {
      const r = fresh();
      const at = (k: number) => review(reviews[Math.min(k, reviews.length - 1)]!);
      let k = 0, ai = 0;
      for (let step = 0; ; step++) {
        expect(step).toBeLessThan(12);
        const now = at(k), move = nextMove(r, now, {}, sheet);
        if (move.do === 'end') {
          const open = now.items.filter(callsForChange);
          if (open.length && r.rounds < MAX_ROUNDS) expect(r.asked).toContain(signature(open, []));
          expect(open.some(isSteelItem) && sheet && !r.sized).toBe(false);
          break;
        }
        if (move.do === 'steel') { expect(sheet).toBe(true); r.sized = true; k++; continue; }
        expect(move.items.length).toBeGreaterThan(0);
        expect(move.items.every(callsForChange)).toBe(true);
        ai++; r.rounds++; r.asked.push(signature(move.items, move.extra)); r.sized = false; k++;
      }
      expect(ai).toBeLessThanOrEqual(MAX_ROUNDS);
    }));
  });
});

describe('how far a correction goes', () => {
  it('recommends the least that can do: sizes for profiles and sag, the affected elements too for the rest or once sizes fell short', () => {
    expect(repairSpec(review([item('steel-g1'), ...[...SAG].map((k) => item(k))])).recommended).toBe('modify');
    expect(repairSpec(review([item('steel-g1'), item('uplift', 'warn')])).recommended).toBe('adapt');
    expect(repairSpec(review([item('steel-g1')]), 'modify').recommended).toBe('adapt');
  });

  it('tells the AI every finding, what it may touch, and whose job the profiles are', () => {
    for (const way of ['modify', 'adapt', 'rebuild'] as Scope[]) for (const sized of [true, false]) {
      const said = repairPrompt(way, ['one [members 1]', 'two [nodes 2]'], { digest: 'NUMBERS', sized });
      for (const x of ['- one [members 1]', '- two [nodes 2]', 'NUMBERS']) expect(said).toContain(x);
      expect(said.includes('do not change them for their strength')).toBe(!sized);
      expect(said.includes('do not build it again')).toBe(way !== 'rebuild');
    }
    expect(repairPrompt('modify', ['x'], { sized: false })).toContain('Do not add, move or take out elements');
  });
});
