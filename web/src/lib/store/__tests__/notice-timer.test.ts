import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NOTICE_AUTO_CLOSE_MS, noticeTimer } from '../notice-timer';
import { belowFloatingBar, floatingBar } from '../floating-bar.svelte';

describe('a notice the reader may close', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); floatingBar.rect = null; });

  it('closes itself five seconds after it shows, and not while held', () => {
    const closed = vi.fn();
    const timer = noticeTimer(closed);
    timer.start();
    vi.advanceTimersByTime(NOTICE_AUTO_CLOSE_MS - 1);
    expect(closed).not.toHaveBeenCalled();
    timer.stop();
    vi.advanceTimersByTime(NOTICE_AUTO_CLOSE_MS);
    expect(closed).not.toHaveBeenCalled();
    timer.start();
    vi.advanceTimersByTime(NOTICE_AUTO_CLOSE_MS);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(NOTICE_AUTO_CLOSE_MS).toBe(5000);
  });

  it('starts below the floating bar when the bar sits at the top of the model', () => {
    expect(belowFloatingBar()).toBe(8);
    floatingBar.rect = { left: 300, top: 10, w: 500, h: 40 };
    expect(belowFloatingBar()).toBe(58);
    floatingBar.rect = { left: 300, top: 400, w: 500, h: 40 };
    expect(belowFloatingBar()).toBe(8);
  });
});
