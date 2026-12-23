export const SYNC_EVERY_MS = 30_000;

export interface SyncEnv {
  target: EventTarget;
  doc: EventTarget & { visibilityState: string };
}

/** Runs `sync` when the app gets the focus back or becomes visible, and every SYNC_EVERY_MS while it stays visible. Returns the stop. */
export function whileVisible(sync: () => void, env: SyncEnv): () => void {
  const visible = () => env.doc.visibilityState === 'visible';
  const onFocus = () => sync();
  const onVisibility = () => {
    if (visible()) sync();
  };
  env.target.addEventListener('focus', onFocus);
  env.doc.addEventListener('visibilitychange', onVisibility);
  const timer = setInterval(() => {
    if (visible()) sync();
  }, SYNC_EVERY_MS);
  return () => {
    env.target.removeEventListener('focus', onFocus);
    env.doc.removeEventListener('visibilitychange', onVisibility);
    clearInterval(timer);
  };
}

export const browserSyncEnv = (): SyncEnv => ({ target: window, doc: document });
