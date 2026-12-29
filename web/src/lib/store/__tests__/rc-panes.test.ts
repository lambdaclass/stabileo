import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_PANES, rcPanes, readPanes } from '../rc-panes.svelte';

describe('the views beside the sheets', () => {
  beforeEach(() => rcPanes.reset());

  it('adds views not on screen yet, up to three, and folds away with the last one', () => {
    rcPanes.add(); rcPanes.add(); rcPanes.add();
    expect(rcPanes.panes.map((p) => p.view)).toEqual(['plan', 'use', 'cage']);
    expect(rcPanes.panes).toHaveLength(MAX_PANES);
    for (const p of [...rcPanes.panes]) rcPanes.remove(p.id);
    expect(rcPanes.panes.map((p) => p.view)).toEqual(['cage']);
    expect(rcPanes.fold).toBe('side');
  });

  it('keeps the divider inside its limits and unfolds when it is dragged', () => {
    rcPanes.setFold('main');
    rcPanes.setSplit(0.05);
    expect([rcPanes.split, rcPanes.fold]).toEqual([0.25, null]);
    rcPanes.setSplit(2);
    expect(rcPanes.split).toBe(0.8);
  });

  it('changes one view and one storey without touching the others', () => {
    rcPanes.add();
    const [a, b] = rcPanes.panes;
    rcPanes.setView(b!.id, 'pressure');
    rcPanes.setStorey(a!.id, 'N2');
    expect(rcPanes.panes.map((p) => [p.view, p.storey])).toEqual([['plan', 'N2'], ['pressure', null]]);
  });

  it('starts clean from anything it cannot read', () => {
    const clean = { split: 0.58, fold: null, views: ['plan'] };
    for (const raw of [null, '', '{', '7', '{"views":["nope"],"split":"x","fold":"up"}']) expect(readPanes(raw)).toEqual(clean);
    expect(readPanes('{"views":["cage","plan","use","bars"],"split":9,"fold":"side"}')).toEqual({ split: 0.8, fold: 'side', views: ['cage', 'plan', 'use'] });
  });
});
