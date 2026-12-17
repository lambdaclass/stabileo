/** A notice the reader may close closes itself after this long, unless it is open, pointed at or focused. */
export const NOTICE_AUTO_CLOSE_MS = 5000;

export function noticeTimer(onExpire: () => void, ms = NOTICE_AUTO_CLOSE_MS) {
  let id: ReturnType<typeof setTimeout> | undefined;
  return {
    start(): void { this.stop(); id = setTimeout(onExpire, ms); },
    stop(): void { if (id !== undefined) clearTimeout(id); id = undefined; },
  };
}
