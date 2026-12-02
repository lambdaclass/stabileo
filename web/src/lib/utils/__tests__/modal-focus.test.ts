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
  it('keeps fixed controls, which have no offsetParent, in the trap and skips undrawn ones at either end', async () => {
    vi.stubGlobal('HTMLElement', El);
    vi.stubGlobal('document', doc);
    const before = new El('before', 0), close = new El('close'), ok = new El('ok'), after = new El('after', 0);
    const all = [before, close, ok, after];
    let onKey: (e: { key: string; shiftKey: boolean; preventDefault(): void }) => void = () => {};
    const dialog = Object.assign(new El('dialog'), {
      querySelectorAll: () => all,
      contains: (el: unknown) => all.includes(el as El),
      hasAttribute: () => true,
      addEventListener: (_: string, f: typeof onKey) => { onKey = f; },
      removeEventListener: () => {},
    });
    const { modalFocus } = await import('../modal-focus');
    modalFocus(dialog as unknown as HTMLElement);
    expect(doc.activeElement, 'the first drawn control takes the focus').toBe(close);
    const press = (shiftKey: boolean) => {
      const e = { key: 'Tab', shiftKey, preventDefault: vi.fn() };
      onKey(e);
      return e.preventDefault.mock.calls.length > 0;
    };
    expect(press(false), 'Tab from close goes on to ok, the browser’s own step').toBe(false);
    ok.focus();
    expect(press(false), 'ok is the last drawn control').toBe(true);
    expect(doc.activeElement).toBe(close);
    expect(press(true), 'close is the first drawn control').toBe(true);
    expect(doc.activeElement).toBe(ok);
  });
});
