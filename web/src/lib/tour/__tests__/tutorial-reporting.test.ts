import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';

const events = vi.hoisted(() => ({ started: vi.fn(), finished: vi.fn(), left: vi.fn() }));
vi.mock('../tutorial-events', () => ({ tutorialEvents: events }));

beforeAll(() => {
  const mem = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) });
});
// The demos' own timers (up to 120 ms) still reach for the stubbed window after the last test.
afterAll(async () => { await new Promise((r) => setTimeout(r, 200)); vi.unstubAllGlobals(); });
beforeAll(async () => { await import('../demos'); }, 60_000);
beforeEach(() => { events.started.mockClear(); events.finished.mockClear(); events.left.mockClear(); });

describe('what a walkthrough reports', () => {
  it('the card it was left on, and its end once however often the last card is reached', async () => {
    const { stepsOf } = await import('../demos');
    const steps = stepsOf('results');
    steps[2].onEnd?.();
    expect(events.left).toHaveBeenCalledExactlyOnceWith('results', 3, steps.length);

    const last = steps.at(-1)!;
    last.onEnter?.();
    last.onEnter?.();
    last.onEnd?.();
    expect(events.finished).toHaveBeenCalledExactlyOnceWith('results', true);
    expect(events.left).toHaveBeenCalledTimes(1);
  });

  it('the welcome, which asks nothing of the reader, is finished without activating the account', async () => {
    const { stepsOf } = await import('../demos');
    stepsOf('welcome').at(-1)!.onEnter?.();
    expect(events.finished).toHaveBeenCalledExactlyOnceWith('welcome', false);
  });
});
