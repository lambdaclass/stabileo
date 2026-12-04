/**
 * A `#ded=` link opens its project as opening the `.ded` would: the admin site makes them for
 * projects shared for research.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadFromURLHash } from '../url-sharing';
import { DED_HASH, encodeDed } from '../ded-link';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import { serializeProject } from '../../store/file';
import { routeKind } from '../../public-route';

beforeEach(() => {
  vi.stubGlobal('window', { dispatchEvent: vi.fn() });
  vi.stubGlobal('history', { replaceState: vi.fn() });
  vi.stubGlobal('location', { hash: '', pathname: '/app/basic', search: '', origin: 'https://x' });
  vi.stubGlobal('queueMicrotask', (callback: () => void) => callback());
  uiStore.analysisMode = '2d';
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  modelStore.clear();
  uiStore.analysisMode = '2d';
});

describe('a #ded= link', () => {
  it('opens the project it carries, and clears the fragment', async () => {
    await modelStore.loadExample('portal-frame');
    const ded = serializeProject();
    const nodes = modelStore.nodes.size;
    modelStore.clear();

    location.hash = DED_HASH + encodeDed(ded);
    expect(loadFromURLHash()).toBe('data');

    expect(modelStore.nodes.size).toBe(nodes);
    expect(history.replaceState).toHaveBeenCalledWith(null, '', '/app/basic');
  });

  it('sends the reader to the app from any path, as the other shared-model links do', () => {
    expect(routeKind({ pathname: '/', search: '', hash: `${DED_HASH}abc` }).kind).toBe('app');
  });

  it('a damaged one opens nothing and says so', () => {
    const toast = vi.spyOn(uiStore, 'toast');
    location.hash = `${DED_HASH}not-a-project`;
    expect(loadFromURLHash()).toBeNull();
    expect(modelStore.nodes.size).toBe(0);
    expect(toast).toHaveBeenCalledWith(expect.any(String), 'error');
  });
});
