import { afterEach, describe, expect, it, vi } from 'vitest';
import { uiStore } from '../../store';
import { draftViewQuiet, extentOf, frameModel, quietDraftView, restoreDraftView } from '../draft-view';

const overlays = () => [uiStore.showNodeLabels3D, uiStore.showElementLabels3D, uiStore.showLengths3D, uiStore.showLoads3D];

afterEach(() => {
  restoreDraftView();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a pending AI draft in PRO', () => {
  it('is shown without labels, lengths or load glyphs, and the settings come back as they were', () => {
    uiStore.analysisMode = 'pro';
    uiStore.showNodeLabels3D = true;
    uiStore.showElementLabels3D = true;
    uiStore.showLengths3D = false;
    uiStore.showLoads3D = true;
    quietDraftView();
    expect(overlays()).toEqual([false, false, false, false]);
    quietDraftView();
    expect(draftViewQuiet()).toBe(true);
    restoreDraftView();
    expect(overlays()).toEqual([true, true, false, true]);
    expect(draftViewQuiet()).toBe(false);
  });

  it('leaves Basic as it is', () => {
    uiStore.analysisMode = '3d';
    uiStore.showNodeLabels3D = true;
    quietDraftView();
    expect(uiStore.showNodeLabels3D).toBe(true);
    expect(draftViewQuiet()).toBe(false);
  });
});

describe('framing a draft', () => {
  it('asks both viewports to fit the model, once the panel has settled and again after', () => {
    vi.useFakeTimers();
    const target = new EventTarget();
    const seen: number[] = [];
    target.addEventListener('stabileo-zoom-to-fit', (e) => { expect((e as CustomEvent).detail).toEqual({ tight: true }); seen.push(Date.now()); });
    vi.stubGlobal('window', target);
    const t0 = Date.now();
    frameModel();
    vi.advanceTimersByTime(1000);
    expect(seen.map((t) => t - t0)).toEqual([200, 600]);
  });

  it('tells a changed extent from the same one', () => {
    const a = extentOf([{ x: 0, y: 0, z: 0 }, { x: 10, y: 10, z: 5.6 }]);
    expect(extentOf([{ x: 10, y: 10, z: 5.6 }, { x: 5, y: 5 }, { x: 0, y: 0, z: 0 }])).toBe(a);
    expect(extentOf([{ x: 0, y: 0, z: 0 }, { x: 10, y: 13, z: 5.6 }])).not.toBe(a);
  });
});
