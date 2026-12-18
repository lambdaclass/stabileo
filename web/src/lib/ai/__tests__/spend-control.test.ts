import { describe, expect, it } from 'vitest';
import { notRunMessage, spendOperation, spendPrompt } from '../spend-control.svelte';

describe('spend control in the AI panel', () => {
  it('names the operation from what the request carries', () => {
    expect(spendOperation(3, false)).toEqual({ operation: 'read_plan', sheets: 3 });
    expect(spendOperation(0, false, 'ask')).toEqual({ operation: 'chat' });
    expect(spendOperation(0, true)).toEqual({ operation: 'edit_model' });
    expect(spendOperation(0, false)).toEqual({ operation: 'build_model' });
  });

  it('asks one question at a time; a new one answers the earlier no', async () => {
    const e = { quote_id: 'q1', micros: 2_390_000 } as never;
    const first = spendPrompt.ask(e);
    const second = spendPrompt.ask({ ...(e as object), quote_id: 'q2' } as never);
    expect(await first).toBe(false);
    expect(spendPrompt.pending).toMatchObject({ quote_id: 'q2' });
    spendPrompt.answer(true);
    expect(await second).toBe(true);
    expect(spendPrompt.pending).toBeNull();
  });

  it('says why nothing ran, and nothing when it ran', () => {
    expect(notRunMessage({ status: 'refused', estimate: null, reason: 'monthly_cap' })).toEqual({ key: 'spend.blocked.monthly_cap', tone: 'warning' });
    expect(notRunMessage({ status: 'unavailable', reason: 'x' })?.key).toBe('spend.unavailable');
    expect(notRunMessage({ status: 'uncertain' })?.key).toBe('spend.uncertain');
    expect(notRunMessage({ status: 'declined', estimate: {} as never })?.key).toBe('ai.spend.declined');
    expect(notRunMessage({ status: 'disabled', value: 1 })).toBeNull();
  });
});
