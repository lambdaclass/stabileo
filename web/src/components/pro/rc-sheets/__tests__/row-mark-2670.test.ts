import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import RcVerticalTable from '../RcVerticalTable.svelte';
import { rowMark } from '../../../../lib/store/rc-sheets-resize';
import { check } from '../../../../lib/rc-sheets/types';
import { WALL_MESH_CHECK } from '../../../../lib/rc-sheets/wall-mesh-notice';
import { wall } from '../../../../lib/rc-sheets/plans/__tests__/fixtures';
import type { SheetRows } from '../../../../lib/store/rc-sheets.svelte';

const verified = wall();
const meshOnly = { ...wall(), key: 'wall:2:0', name: 'M2', status: 'fail' as const, verifications: [...wall().verifications, check(WALL_MESH_CHECK, false, { clause: '', demand: '1', capacity: '≥ 2' })] };
const noFit = { ...wall(), key: 'wall:3:0', name: 'M3', status: 'fail' as const, verifications: [...wall().verifications, check('rcSheets.v.wallShear', false)] };
const handSet = { ...meshOnly, key: 'wall:4:0', name: 'M4', isAdopted: true };

const tableOf = (row: typeof verified) => render(RcVerticalTable, { props: {
  items: [{ kind: 'row', row }], rows: {} as SheetRows, code: 'CIRSOC 201-2025',
  endZones: false, slabCover: 0.025, edited: new Set<string>(), onpick() {}, onleave() {},
} }).body;

describe('a row whose proposal does not verify for missing input keeps its failing mark', () => {
  it('marks it ✕ with the missing input as the reason, apart from a row nothing fits', () => {
    expect(rowMark(meshOnly, [], false)).toEqual({ kind: 'needs', title: 'rcSheets.status.needsMesh' });
    expect(rowMark(noFit, [], false)).toEqual({ kind: 'none', title: 'rcSheets.alt.closest' });
    expect(rowMark(verified, [], false)).toEqual(verified.isAdopted ? null : { kind: 'proposal' });
    expect(rowMark(handSet, [], true)).toEqual({ kind: 'edited' });
    expect(rowMark(handSet, [], false)).toBeNull();
  });

  it('draws the ✕ in the vertical table, with no proposal tag', () => {
    const html = tableOf(meshOnly);
    expect(html).toContain('data-testid="rc-needs-input-tag"');
    expect(html).toMatch(/class="tag none[^"]*"[^>]*title="Needs a finer wall mesh"[^>]*>✕</);
    expect(html).not.toMatch(/class="tag[^"]*"[^>]*>P</);
    expect(html).not.toContain('data-testid="rc-no-arrangement-tag"');
    expect(tableOf(noFit)).toContain('data-testid="rc-no-arrangement-tag"');
    expect(tableOf(verified)).not.toContain('✕');
  });
});
