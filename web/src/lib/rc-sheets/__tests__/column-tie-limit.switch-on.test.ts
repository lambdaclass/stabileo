import { expect, it } from 'vitest';
import { t } from '../../i18n';
import { columnTieLayout } from '../column-ties';
import type { ColumnRow } from '../column-row';

const row = (lu: number) => ({
  family: 'column', b: 0.4, h: 0.4, demand: { lu }, adopted: { corner: 16, dx: 16, nx: 1, dy: 16, ny: 1, tieDia: 8, tieSpacing: 0.2 },
  checks: { tieMax: 0.2, shearX: 0, shearY: 0 },
}) as ColumnRow;

it.skip('known wrong result: #2670 refuses a partial column tie layout at the existing 2000-tie limit', () => {
  expect(columnTieLayout(row(400), 'aci318-19').ties).toHaveLength(2000);
  expect(() => columnTieLayout(row(400.2), 'aci318-19')).toThrow(t('rcSheets.v.columnTieLimit'));
});
