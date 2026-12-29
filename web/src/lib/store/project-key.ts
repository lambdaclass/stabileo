import { onSwitchReset } from './switch-2d';

const fresh = (): string => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

let current = fresh();

/**
 * Which project the tab on screen holds: the same through edits, undo and a visit to other tabs,
 * and another once a different model takes the tab (a file opened, an example, a new project).
 */
export const projectKey = {
  get current(): string { return current; },
  /** What the tab being restored carried; a tab kept before keys were is known by its id. */
  adopt(key: string | undefined, tabId: string): void { current = key ?? tabId; },
};

onSwitchReset(() => { current = fresh(); });
