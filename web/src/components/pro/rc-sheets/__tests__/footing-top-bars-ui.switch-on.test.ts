import { beforeEach, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { i18n } from '../../../../lib/i18n';
import { rulesFor } from '../../../../lib/rc-sheets/codes';
import type { FootingAdopted, FootingDemand } from '../../../../lib/rc-sheets/footing-types';
import { makeFmt } from '../../../../lib/rc-sheets/format';
import { historyStore, modelStore } from '../../../../lib/store';
import RcFootingDetail from '../RcFootingDetail.svelte';

const act = (combo: string, N: number, My: number) => ({ combo, N, Mx: 0, My, Vx: 0, Vy: 0, dead: { least: 0.9, most: 0.9 } });
const demand = (My: number): FootingDemand => ({
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 },
  service: { combo: 'D + L', N: 600, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 1,
  combos: [act('1.2D+1.6L', 780, 0), act('0.9D+E', 600, My)], soil: { name: 'S', allowable: 200 },
});
const mesh = { dia: 16, spacing: 0.15 };
const base: FootingAdopted = { B: 3, L: 3, h: 0.5, ex: 0, ey: 0, x: mesh, y: mesh, dowels: { count: 8, dia: 16 } };
const html = (My: number, adopted: FootingAdopted) => {
  const row = rulesFor('cirsoc201-2025').footingRow(demand(My), { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } }, adopted, makeFmt('.'));
  return render(RcFootingDetail, { props: { row, code: 'cirsoc201-2025' } }).body;
};

beforeEach(() => { modelStore.clear(); historyStore.clear(); i18n.locale = 'en'; });

describe('the top bars of an adopted footing', () => {
  it('can be typed where the base lifts, even with none adopted, and only along that axis', () => {
    const bare = html(900, base);
    expect(bare).toContain('data-testid="rc-footing-top-x"');
    expect(bare).not.toContain('data-testid="rc-footing-top-y"');
    const laid = html(900, { ...base, tops: { x: { dia: 20, spacing: 0.15 } } });
    expect(laid).toContain('X Ø16 c/15 / Ø20 c/15 · Y Ø16 c/15</text>');
    expect(bare).toContain('X Ø16 c/15 · Y Ø16 c/15</text>');
    expect(laid).toMatch(/data-testid="rc-footing-top-x"[\s\S]*?<option value="20" selected/);
  });

  it('are not asked of a base that stays down', () => {
    expect(html(300, base)).not.toContain('data-testid="rc-footing-top-');
  });
});
