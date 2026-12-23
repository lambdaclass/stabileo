import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('the welcome a new account is owed', () => {
  let storage: Map<string, string>;

  beforeEach(() => {
    vi.resetModules();
    storage = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => void storage.set(k, v),
      removeItem: (k: string) => void storage.delete(k),
    });
  });

  it('is shown now when the account was what the visit was for', async () => {
    const { welcome, signupWasTheGoal } = await import('../welcome.svelte');
    for (const placement of ['account_button', 'link', 'gate.editor']) expect(signupWasTheGoal(placement)).toBe(true);
    welcome.queue();
    expect(welcome.due).toBe(true);
  });

  it('waits for the next visit when the account was made to save, export or send a comment', async () => {
    const { welcome, signupWasTheGoal } = await import('../welcome.svelte');
    for (const placement of ['gate.save', 'gate.export', 'gate.feedback', 'gate.share', 'gate.unknown', 'ai_panel']) {
      expect(signupWasTheGoal(placement)).toBe(false);
    }
    welcome.queue();
    welcome.later();
    expect(welcome.due).toBe(false);
    expect(welcome.pending).toBe(true);
    expect(storage.get('stabileo-welcome-pending')).toBe('1');

    vi.resetModules();
    const next = await import('../welcome.svelte');
    expect(next.welcome.due).toBe(true);
    expect(next.welcome.take()).toBe(true);
    expect(storage.has('stabileo-welcome-pending')).toBe(false);
    expect(next.welcome.due).toBe(false);
  });

  it('starts only once no window is open over the editor, and not at all once cancelled', async () => {
    vi.useFakeTimers();
    try {
      const { whenNothingOpen } = await import('../welcome.svelte');
      let open = true;
      let runs = 0;
      whenNothingOpen(() => runs++, () => open);
      vi.advanceTimersByTime(5000);
      expect(runs).toBe(0);
      open = false;
      vi.advanceTimersByTime(600);
      expect(runs).toBe(1);
      vi.advanceTimersByTime(5000);
      expect(runs).toBe(1);

      const cancel = whenNothingOpen(() => runs++, () => false);
      cancel();
      vi.advanceTimersByTime(5000);
      expect(runs).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
