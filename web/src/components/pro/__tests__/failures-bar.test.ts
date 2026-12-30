import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import FailuresBar from '../FailuresBar.svelte';
import { failingNow, registerFailing, type FailingFamily } from '../../../lib/store/failing-members.svelte';
import { tabRows } from '../../../lib/store/rc-sheets-failing';
import { setLocale } from '../../../lib/i18n';
import type { SheetRows } from '../../../lib/store/rc-sheets.svelte';

const none = { read: () => null, open: () => {} };
const publish = (id: string, families: FailingFamily[], stale = false) => {
  const open = vi.fn();
  registerFailing(id, { read: () => ({ families, stale }), open });
  return open;
};
const html = (foot = false) => { setLocale('en'); return render(FailuresBar, { props: { foot } }).body; };

afterEach(() => { for (const id of ['rc', 'steel']) registerFailing(id, none); });

describe('the bar at the foot of PRO says what fails', () => {
  it('is not there while no sheet has rows, nor on the page when none fails', () => {
    registerFailing('rc', none); registerFailing('steel', none);
    expect(failingNow()).toBeNull();
    expect(html()).not.toContain('failures-bar');
    publish('rc', [{ tab: 'beam', label: 'rcSheets.tab.beam', fail: 0 }]);
    expect(failingNow()).toEqual({ chips: [], stale: false });
    expect(html()).not.toContain('failures-bar');
    expect(html(true)).toContain('data-failing="0"');
  });

  it('adds up the sheets and names only the families that fail', () => {
    publish('rc', [{ tab: 'beam', label: 'rcSheets.tab.beam', fail: 3 }, { tab: 'slab', label: 'rcSheets.tab.slab', fail: 0 }]);
    publish('steel', [{ tab: 'brace', label: 'steelSheet.role.brace', fail: 2 }]);
    const out = html();
    expect(out).toContain('data-failing="5"');
    expect(out).toContain('failures-rc-beam');
    expect(out).toContain('failures-steel-brace');
    expect(out).not.toContain('failures-rc-slab');
  });

  it('under a line that says how many, it only names the families', () => {
    publish('rc', [{ tab: 'beam', label: 'rcSheets.tab.beam', fail: 3 }]);
    setLocale('en');
    const out = render(FailuresBar, { props: { named: true } }).body;
    expect(out).toContain('failures-rc-beam');
    expect(out).not.toContain('<strong');
  });

  it('a stale count says so', () => {
    publish('rc', [{ tab: 'beam', label: 'rcSheets.tab.beam', fail: 1 }], true);
    registerFailing('steel', none);
    expect(html()).toMatch(/class="[^"]*\bstale\b/);
    publish('rc', [{ tab: 'beam', label: 'rcSheets.tab.beam', fail: 0 }], true);
    expect(html(true), 'none failing, in results the model has left behind').toMatch(/class="[^"]*\bstale\b/);
    publish('steel', [{ tab: 'brace', label: 'steelSheet.role.brace', fail: 2 }]);
    expect(html(), 'the total counts the sheet that is behind').toMatch(/class="[^"]*\bstale\b/);
  });

  it('reads each sheet once to say it all', () => {
    const read = vi.fn(() => ({ families: [{ tab: 'beam', label: 'rcSheets.tab.beam', fail: 1 }], stale: false }));
    registerFailing('rc', { read, open: () => {} });
    html();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('each family opens its own sheet', () => {
    const open = publish('rc', [{ tab: 'beam', label: 'rcSheets.tab.beam', fail: 1 }], true);
    failingNow()!.chips[0]!.open();
    expect(open).toHaveBeenCalledWith('beam');
  });
});

describe('what a tab of the concrete sheets counts', () => {
  const rows = {
    line: [{ group: 1, status: 'ok' }, { group: 2, status: 'ok' }, { group: 3, status: 'fail' }],
    beam: [{ status: 'fail', demand: { line: { group: 2 } } }, { status: 'ok', demand: { line: { group: 1 } } }],
    column: [{ status: 'fail' }, { status: 'warn' }], wall: [{ status: 'none' }], slab: [], slabPlan: [], punching: [], footing: [], stair: [],
  } as unknown as SheetRows;

  it('a beam line fails with any of its spans; columns and walls share theirs', () => {
    expect(tabRows(rows, 'beam', 'auto').map((r) => r.status)).toEqual(['ok', 'fail', 'fail']);
    expect(tabRows(rows, 'vertical', 'auto').filter((r) => r.status === 'fail')).toHaveLength(1);
    expect(tabRows(rows, 'slab', 'auto')).toEqual([]);
  });
});

describe('opening the rows that fail', () => {
  it('asks each sheet for its tab, with only those rows', async () => {
    vi.resetModules();
    const { openFailingRc, openRcSheetsAt } = await import('../../../lib/store/rc-sheets-nav.svelte');
    const nav = (await import('../../../lib/store/rc-sheets-nav.svelte')).rcSheetsNav;
    openFailingRc('vertical');
    expect([nav.pending, nav.failing]).toEqual(['vertical', true]);
    nav.clearFailing();
    expect(nav.failing).toBe(false);
    openFailingRc('beam');
    openRcSheetsAt('footing');
    expect([nav.pending, nav.failing], 'another way in asks for every row').toEqual(['footing', false]);
  });
});
