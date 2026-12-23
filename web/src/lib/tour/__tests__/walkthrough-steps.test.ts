import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import type { TourStep } from '../../store/tour.svelte';

beforeAll(() => {
  const mem = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) });
});
// The demos' own timers (up to 120 ms) still reach for the stubbed window after the last test.
afterAll(async () => { await new Promise((r) => setTimeout(r, 200)); vi.unstubAllGlobals(); });
beforeAll(async () => {
  await import('../demos');
  vi.stubGlobal('window', { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {}, innerHeight: 900, innerWidth: 1400 });
  vi.stubGlobal('document', { querySelector: () => null });
  vi.stubGlobal('requestAnimationFrame', () => 0);
}, 60_000);

const byId = (steps: TourStep[], id: string) => steps.find((s) => s.id === id)!;
/** What `tourStore.end()` runs on the card the reader closes the walkthrough from. */
const closeOn = (step: TourStep) => { step.onExit?.(); step.onEnd?.(); };

describe('drawing a beam', () => {
  it('keeps what the reader drew when they go back to the first cards', async () => {
    const { buildModelling2D } = await import('../demos/modelling-2d');
    const { modelStore } = await import('../../store');
    const steps = buildModelling2D();
    modelStore.addNode(9, 9);
    byId(steps, 'welcome').onEnter?.();
    byId(steps, 'nodes').onEnter?.();
    expect(modelStore.nodes.size).toBe(0);

    modelStore.addNode(0, 0);
    modelStore.addNode(6, 0);
    byId(steps, 'member').onEnter?.();
    byId(steps, 'nodes').onEnter?.();
    byId(steps, 'welcome').onEnter?.();
    expect(modelStore.nodes.size).toBe(2);
  });
});

describe('the kinematic analysis walkthrough', () => {
  async function opened() {
    const { buildKinematics } = await import('../demos/kinematics');
    const { modelStore } = await import('../../store');
    const steps = buildKinematics();
    byId(steps, 'welcome').onEnter?.();
    await vi.waitFor(() => expect(modelStore.supports.size).toBeGreaterThan(1), { timeout: 20_000 });
    return { steps, supports: () => modelStore.supports.size, whole: modelStore.supports.size };
  }

  it('leaves the beam whole when it is finished', async () => {
    const { steps, supports, whole } = await opened();
    byId(steps, 'break-it').onEnter?.();
    expect(supports()).toBe(whole - 1);
    const done = byId(steps, 'done');
    done.onEnter?.();
    expect(supports()).toBe(whole);
    closeOn(done);
    expect(supports()).toBe(whole);
  }, 30_000);

  it('puts the support back when it is closed halfway', async () => {
    for (const card of ['break-it', 'recompute', 'verdict']) {
      const { steps, supports, whole } = await opened();
      byId(steps, 'break-it').onEnter?.();
      closeOn(byId(steps, card));
      expect(supports(), card).toBe(whole);
    }
  }, 60_000);

  it('shows the mechanism again on the way back, and the whole beam before it is broken', async () => {
    const { steps, supports, whole } = await opened();
    byId(steps, 'break-it').onEnter?.();
    byId(steps, 'done').onEnter?.();
    byId(steps, 'verdict').onEnter?.();
    expect(supports()).toBe(whole - 1);
    byId(steps, 'recompute').onEnter?.();
    byId(steps, 'break-it').onEnter?.();
    expect(supports()).toBe(whole - 1);
    byId(steps, 'reading').onEnter?.();
    expect(supports()).toBe(whole);
    byId(steps, 'break-it').onEnter?.();
    expect(supports()).toBe(whole - 1);
  }, 30_000);
});
