import { holdPrerender } from '../../../../lib/prerender-hold';

const SLICE = 7;
const PAUSE = 90;

/**
 * Work too long for one frame: runs in slices between frames once its input has rested, and keeps
 * showing the last finished answer meanwhile. Asking for the input already answered or under way
 * does nothing.
 */
export class Background<T> {
  value = $state.raw<T | null>(null);
  busy = $state(false);
  #key: string | null = null;
  #timer: ReturnType<typeof setTimeout> | null = null;
  #settle: (() => void) | null = null;

  run(key: string, work: () => Generator<unknown, T>, pause = PAUSE) {
    if (key === this.#key) return;
    this.#stop();
    this.#key = key;
    this.busy = true;
    void holdPrerender(new Promise<void>(resolve => { this.#settle = resolve; }));
    let steps: Generator<unknown, T> | null = null;
    const slice = () => {
      const until = performance.now() + SLICE;
      try {
        steps ??= work();
        let step = steps.next();
        while (!step.done && performance.now() < until) step = steps.next();
        if (!step.done) { this.#timer = setTimeout(slice, 0); return; }
        this.value = step.value;
      } catch (error) {
        console.error('Background work failed', error);
        this.value = null;
      }
      this.#finish();
    };
    this.#timer = setTimeout(slice, this.value === null ? 0 : pause);
  }

  cancel() { this.#stop(); this.#key = null; }

  #finish() { this.#timer = null; this.busy = false; this.#settle?.(); this.#settle = null; }
  #stop() { if (this.#timer !== null) clearTimeout(this.#timer); this.#finish(); }
}
