/**
 * Giving the page a turn between slices of a long piece of work. A hidden tab draws no frame and
 * has its timers held to one a second, later to one a minute, so there the turn is a message to
 * itself, which no browser holds back: work started keeps its pace with the tab out of sight.
 */
let channel: MessageChannel | null = null;
const waiting: Array<() => void> = [];

function message(): Promise<void> {
  if (!channel) {
    channel = new MessageChannel();
    channel.port1.onmessage = () => waiting.shift()?.();
  }
  return new Promise((resolve) => { waiting.push(resolve); channel!.port2.postMessage(null); });
}

const page = () => (globalThis as { document?: Document }).document;

/** After what is queued already. */
export function nextTurn(): Promise<void> {
  return page()?.hidden ? message() : new Promise((r) => setTimeout(r, 0));
}

/** After the page has drawn a frame, or 50 ms if it draws none; at once in a tab that is hidden, or is hidden meanwhile. */
export function pageDrawn(): Promise<void> {
  const doc = page(), raf = (globalThis as { requestAnimationFrame?: (cb: () => void) => number }).requestAnimationFrame;
  if (typeof raf !== 'function' || doc?.hidden) return nextTurn();
  return new Promise((resolve) => {
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      doc?.removeEventListener?.('visibilitychange', onHide);
      void nextTurn().then(resolve);
    };
    const onHide = () => { if (doc?.hidden) go(); };
    doc?.addEventListener?.('visibilitychange', onHide);
    raf(go);
    setTimeout(go, 50);
  });
}
