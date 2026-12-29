import { describe, it, expect, beforeEach, vi } from 'vitest';

const trackUsage = vi.hoisted(() => vi.fn());
const milestone = vi.hoisted(() => vi.fn());
vi.mock('../../telemetry/usage', () => ({ trackUsage }));
vi.mock('../../tracking/activity.svelte', () => ({ milestone }));

const { tutorialEvents } = await import('../tutorial-events');

beforeEach(() => { trackUsage.mockClear(); milestone.mockClear(); });

describe('tutorial events', () => {
  it('name the walkthrough, and the card it was left on as one value the admin can count', () => {
    tutorialEvents.started('navigation');
    tutorialEvents.left('navigation', 4, 9);
    expect(trackUsage.mock.calls).toEqual([
      ['tutorial.start', { tutorial: 'navigation' }],
      ['tutorial.leave', { tutorial: 'navigation', at: 'navigation:4', card: 4, cards: 9 }],
    ]);
    expect(milestone).not.toHaveBeenCalled();
  });

  it('a finished walkthrough is the first_tutorial milestone, unless it activates nothing', () => {
    tutorialEvents.finished('modelling-2d', true);
    tutorialEvents.finished('welcome', false);
    expect(trackUsage.mock.calls).toEqual([['tutorial.done', { tutorial: 'modelling-2d' }], ['tutorial.done', { tutorial: 'welcome' }]]);
    expect(milestone).toHaveBeenCalledExactlyOnceWith('first_tutorial');
  });
});
