import { describe, expect, it } from 'vitest';
import { verticalPiers } from '../vertical-list';
import { check } from '../types';
import { WALL_MESH_CHECK } from '../wall-mesh-notice';
import { unverifiedRows } from '../../store/rc-sheets-verified';
import type { ColumnRow } from '../column-row';
import type { WallRow } from '../wall-row';
import type { RowStatus } from '../types';
import type { SheetRows } from '../../store/rc-sheets.svelte';

const mesh = (ok: boolean) => check(WALL_MESH_CHECK, ok, { clause: '', demand: ok ? '2' : '1', capacity: '≥ 2' });
const col = (status: RowStatus = 'ok', isAdopted = false) => ({ family: 'column', key: 'column:C1:N0', name: 'C1', level: 'N0', status, isAdopted, verifications: [check('rcSheets.v.pm', status !== 'fail')], pier: { key: 'p', name: 'M1 + C1', walls: ['M1'], host: 'wall:M1:N0' } }) as unknown as ColumnRow;
const wall = (status: RowStatus, verifications = [mesh(true)], ok = true) => ({ family: 'wall', key: 'wall:M1:N0', name: 'M1', level: 'N0', status, isAdopted: false, verifications, pier: { key: 'p', name: 'M1 + C1', ratio: 0.6, ok, combo: 'U1', columns: [] } }) as unknown as WallRow;
const pierOf = (c: ColumnRow, w: WallRow) => verticalPiers([c], [w])[0]!;
const rowsOf = (c: ColumnRow, w: WallRow): SheetRows => ({ beam: [], line: [], column: [c], slab: [], slabPlan: [], wall: [w], punching: [], footing: [], stair: [], code: 'CIRSOC 201-2025', basis: 'combinations', combos: 1 });

describe('a pier with a wall refused for its mesh', () => {
  it('fails as needing a finer wall mesh, whatever its own check reads from those forces', () => {
    for (const ok of [true, false]) {
      const p = pierOf(col(), wall('fail', [mesh(false)], ok));
      expect(p.status).toBe('fail');
      expect(p.needs).toBe('rcSheets.status.needsMesh');
    }
  });

  it('names nothing missing when its walls are meshed, failing or not', () => {
    expect(pierOf(col(), wall('ok')).needs).toBeNull();
    expect(pierOf(col(), wall('ok')).status).toBe('ok');
    const strength = pierOf(col(), wall('fail', [mesh(true), check('rcSheets.v.wallShear', false)]));
    expect(strength.status).toBe('fail');
    expect(strength.needs).toBeNull();
    expect(pierOf(col(), wall('ok', [mesh(true)], false)).needs).toBeNull();
  });

  it('names the cases missing when every failing member fails only for them and the pier itself verifies', () => {
    const p = pierOf(col(), wall('fail', [mesh(true), check('rcSheets.v.deflectionNoService', false)]));
    expect(p.needs).toBe('rcSheets.status.needsCases');
    expect(pierOf(col(), wall('fail', [mesh(true), check('rcSheets.v.deflectionNoService', false)], false)).needs).toBeNull();
  });

  it('leaves its zone columns, designed from the same forces, out of what is built, unless set by hand', () => {
    expect(unverifiedRows(rowsOf(col(), wall('fail', [mesh(false)]))).map((r) => r.key).sort()).toEqual(['column:C1:N0', 'wall:M1:N0']);
    expect(unverifiedRows(rowsOf(col('ok', true), wall('fail', [mesh(false)]))).map((r) => r.key)).toEqual(['wall:M1:N0']);
    expect(unverifiedRows(rowsOf(col(), wall('ok')))).toEqual([]);
  });
});
