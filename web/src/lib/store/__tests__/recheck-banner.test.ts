import { afterEach, expect, it, vi } from 'vitest';
import { deskUi } from '../design-desk-ui.svelte';
import { dismissFromBoard, recheckBanner } from '../recheck-banner.svelte';

const before = { ...recheckBanner };
afterEach(() => { Object.assign(recheckBanner, before); deskUi.open = false; });

it('closing the board closes the stale notice that is on it', () => {
  const dismiss = vi.fn();
  Object.assign(recheckBanner, { text: 'Results stale', dismiss });
  dismissFromBoard();
  expect(dismiss).toHaveBeenCalledOnce();
});

it('closing the board leaves the stale notice alone while it stands over a workspace on its own', () => {
  const dismiss = vi.fn();
  Object.assign(recheckBanner, { text: 'Results stale', dismiss });
  deskUi.open = true;
  dismissFromBoard();
  expect(dismiss).not.toHaveBeenCalled();
});

it('closing the board with no stale notice reads nothing', () => {
  const dismiss = vi.fn();
  Object.assign(recheckBanner, { text: null, dismiss });
  dismissFromBoard();
  expect(dismiss).not.toHaveBeenCalled();
});
