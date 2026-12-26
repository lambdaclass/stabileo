import { describe, expect, it, vi } from 'vitest';
import { offerStudy, runStudy } from '../study-runs';

describe('an analysis run from outside its panel', () => {
  it('runs where its panel is on screen, with the settings asked, and no longer once it left', async () => {
    const runner = vi.fn(() => ({ ok: true, data: { modes: 3 } }));
    const gone = offerStudy('modal', runner);
    expect(await runStudy('modal', { modes: 3 })).toEqual({ ok: true, data: { modes: 3 } });
    expect(runner).toHaveBeenCalledWith({ modes: 3 });
    gone();
    expect(await runStudy('modal', {}, 5)).toBeNull();
  });
  it('waits for the panel to come', async () => {
    const asked = runStudy('buckling', { modes: 1 }, 1000);
    const gone = offerStudy('buckling', async () => ({ ok: true }));
    expect(await asked).toEqual({ ok: true });
    gone();
  });
  it('a panel that leaves after another took its place does not take that one away', async () => {
    const first = offerStudy('staged', () => ({ ok: false })), second = offerStudy('staged', () => ({ ok: true }));
    first();
    expect(await runStudy('staged')).toEqual({ ok: true });
    second();
  });
});
