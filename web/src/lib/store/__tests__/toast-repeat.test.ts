import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { unifiedPlates } from '../../features';
import { uiStore } from '../index';

describe('a toast that repeats', () => {
  beforeEach(() => { vi.useFakeTimers(); uiStore.toasts.splice(0); });
  afterEach(() => { uiStore.toasts.splice(0); vi.useRealTimers(); });

  it('replaces the one on screen, moves to the newest place and lives its full time again', () => {
    uiStore.toast('Node I: 1 — click on Node J');
    uiStore.toast('Member 9 created', 'success');
    vi.advanceTimersByTime(3000);
    uiStore.toast('Node I: 1 — click on Node J');
    expect(uiStore.toasts.map((x) => x.message)).toEqual(['Member 9 created', 'Node I: 1 — click on Node J']);
    vi.advanceTimersByTime(1500);
    expect(uiStore.toasts.map((x) => x.message)).toEqual(['Node I: 1 — click on Node J']);
    vi.advanceTimersByTime(2600);
    expect(uiStore.toasts).toHaveLength(0);
  });

  it('leaves an error up for twice as long as the rest', () => {
    uiStore.toast('The file could not be read', 'error');
    uiStore.toast('Saved', 'success');
    vi.advanceTimersByTime(4100);
    expect(uiStore.toasts.map((x) => x.message)).toEqual(['The file could not be read']);
    vi.advanceTimersByTime(4000);
    expect(uiStore.toasts).toHaveLength(0);
  });

  it('keeps apart the same words of another kind, and of another action unless unified plates fold them into the one with the action', () => {
    uiStore.toast('Done', 'success');
    uiStore.toast('Done', 'error');
    uiStore.toast('Done', 'success', 'kinematic');
    expect(uiStore.toasts.map((x) => [x.type, x.actionId ?? null])).toEqual(unifiedPlates() ? [['error', null], ['success', 'kinematic']] : [['success', null], ['error', null], ['success', 'kinematic']]);
  });
});
