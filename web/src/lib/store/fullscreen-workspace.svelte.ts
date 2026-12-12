import { untrack } from 'svelte';

let closers = $state<(() => void)[]>([]);

/** Whether a workspace that covers the whole window (the reinforcement sheets) is on screen. */
export const fullScreenWorkspace = {
  get open() { return closers.length > 0; },
  /** Called from an effect: it must not read `open`, or the effect would re-run on its own write. */
  enter(onClose?: () => void): () => void {
    const close = () => onClose?.();
    untrack(() => { closers = [...closers, close]; });
    return () => untrack(() => { closers = closers.filter(fn => fn !== close); });
  },
  closeAll() {
    for (const close of [...closers].reverse()) close();
  },
};
