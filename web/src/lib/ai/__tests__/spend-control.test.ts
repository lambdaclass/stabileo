import { describe, expect, it } from 'vitest';
import { mayHold, notRunMessage, spendOperation, spendPrompt } from '../spend-control.svelte';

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
    expect(notRunMessage({ status: 'unavailable', reason: 'config' })?.key).toBe('spend.configUnknown');
    expect(notRunMessage({ status: 'interrupted', hold: {} as never, error: null })?.key).toBe('spend.interrupted');
    expect(notRunMessage({ status: 'closed', hold: {} as never, holdStatus: 'expired' })?.key).toBe('spend.closedIntent');
    expect(notRunMessage({ status: 'cancelled' })?.key).toBe('ai.requestCancelled');
  });

  it('names the tab that asks, and cancelling its request answers no and frees the question', async () => {
    const e = { quote_id: 'q1', micros: 1 } as never;
    const ac = new AbortController();
    const asked = spendPrompt.ask(e, 'tab-a', ac.signal);
    expect(spendPrompt.tabId).toBe('tab-a');
    ac.abort();
    expect(await asked).toBe(false);
    expect(spendPrompt.pending).toBeNull();
    expect(spendPrompt.tabId).toBeNull();
    expect(await spendPrompt.ask(e, 'tab-a', ac.signal)).toBe(false);
    expect(spendPrompt.pending).toBeNull();
  });

  it('a cancelled request does not answer the question of another tab', async () => {
    const e = { quote_id: 'q1', micros: 1 } as never;
    const ac = new AbortController();
    const first = spendPrompt.ask(e, 'tab-a', ac.signal);
    const second = spendPrompt.ask(e, 'tab-b', new AbortController().signal);
    expect(await first).toBe(false);
    ac.abort();
    expect(spendPrompt.tabId).toBe('tab-b');
    spendPrompt.answer(true);
    expect(await second).toBe(true);
  });

  it('changing the model, by the mode chosen or by asking for a fix, is spent as an edit, and drawings always as a reading', () => {
    expect(spendOperation(0, true, 'modify')).toEqual({ operation: 'edit_model' });
    expect(spendOperation(0, true, 'build')).toEqual({ operation: 'edit_model' });
    expect(spendOperation(0, false, 'build')).toEqual({ operation: 'build_model' });
    expect(spendOperation(0, true, 'ask')).toEqual({ operation: 'chat' });
    expect(spendOperation(2, true, 'modify')).toEqual({ operation: 'read_plan', sheets: 2 });
  });

  it('a kept intent may hold credits only once a reservation was asked for', () => {
    expect(mayHold({ status: 'unavailable', reason: 'config' })).toBe(false);
    expect(mayHold({ status: 'unavailable', reason: 'internal' })).toBe(false);
    expect(mayHold({ status: 'unavailable', reason: 'internal', afterReserving: true })).toBe(true);
    expect(mayHold({ status: 'uncertain' })).toBe(true);
    expect(mayHold({ status: 'interrupted', hold: {} as never, error: null })).toBe(true);
  });
});
