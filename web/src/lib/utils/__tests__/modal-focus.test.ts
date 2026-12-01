import { afterEach, describe, expect, it, vi } from 'vitest';

class El {
  constructor(public name: string, private boxes = 1) {}
  get offsetParent(): null { return null; }
  getClientRects() { return { length: this.boxes }; }
  focus() { doc.activeElement = this; }
}
const doc: { activeElement: El | null } = { activeElement: null };

afterEach(() => vi.unstubAllGlobals());

describe('modalFocus', () => {
  it('keeps a fixed control, which has no offsetParent, in the trap and skips one that is not drawn', async () => {
    vi.stubGlobal('HTMLElement', El);
    vi.stubGlobal('document', doc);
    const close = new El('close'), hidden = new El('hidden', 0), ok = new El('ok');
    let onKey: (e: { key: string; shiftKey: boolean; preventDefault(): void }) => void = () => {};
    const dialog = Object.assign(new El('dialog'), {
      querySelectorAll: () => [close, hidden, ok],
      contains: (el: unknown) => el === close || el === hidden || el === ok,
      hasAttribute: () => true,
      addEventListener: (_: string, f: typeof onKey) => { onKey = f; },
      removeEventListener: () => {},
    });
    const { modalFocus } = await import('../modal-focus');
    modalFocus(dialog as unknown as HTMLElement);
    expect(doc.activeElement).toBe(close);
    ok.focus();
    const tab = { key: 'Tab', shiftKey: false, preventDefault: vi.fn() };
    onKey(tab);
    expect(tab.preventDefault).toHaveBeenCalled();
    expect(doc.activeElement).toBe(close);
    onKey({ ...tab, shiftKey: true });
    expect(doc.activeElement).toBe(ok);
  });
});
