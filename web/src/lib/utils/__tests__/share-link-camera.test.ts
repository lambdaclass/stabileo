import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compressSnapshot, generateShareURL, loadFromURLHash } from '../url-sharing';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import { fitRequest } from '../../store/fit-request.svelte';

const dispatched: string[] = [];

function frame3d() {
  modelStore.clear();
  uiStore.analysisMode = '3d';
  const a = modelStore.addNode(0, 0, 0);
  const b = modelStore.addNode(0, 0, 3);
  const c = modelStore.addNode(6, 0, 3);
  modelStore.addElement(a, b);
  modelStore.addElement(b, c);
}

beforeEach(() => {
  dispatched.length = 0;
  vi.stubGlobal('window', { dispatchEvent: vi.fn((e: Event) => { dispatched.push(e.type); return true; }) });
  vi.stubGlobal('history', { replaceState: vi.fn() });
  vi.stubGlobal('location', { hash: '', origin: 'https://stabileo.test', pathname: '/app/basic', search: '' });
  vi.stubGlobal('queueMicrotask', (callback: () => void) => callback());
  if (fitRequest.pending) fitRequest.retire(fitRequest.pending);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  modelStore.clear();
  uiStore.analysisMode = '2d';
});

describe('the camera a shared 3D link opens with', () => {
  it('frames the model when the link carries no camera', () => {
    frame3d();
    location.hash = `#data=${compressSnapshot(modelStore.snapshot())}`;
    modelStore.clear();
    expect(loadFromURLHash()).toBe('data');
    expect(modelStore.nodes.size).toBe(3);
    expect(fitRequest.pending).not.toBeNull();
    expect(dispatched).not.toContain('stabileo-restore-camera-3d');
  });

  it('stands where the sender stood when the link carries a camera', () => {
    frame3d();
    uiStore.cameraPosition3D = { x: 20, y: -15, z: 12 };
    const link = generateShareURL()!;
    location.hash = link.url.slice(link.url.indexOf('#'));
    modelStore.clear();
    uiStore.cameraPosition3D = { x: 1, y: 1, z: 1 };
    fitRequest.afterLoad();
    const earlier = fitRequest.pending!;
    expect(loadFromURLHash()).toBe('data');
    expect(uiStore.cameraPosition3D).toEqual({ x: 20, y: -15, z: 12 });
    expect(dispatched).toContain('stabileo-restore-camera-3d');
    expect(fitRequest.isCurrent(earlier), 'a fit asked for before the link loaded no longer frames').toBe(false);
  });
});
