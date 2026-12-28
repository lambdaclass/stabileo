import { mainBarCoverMm } from '../codes/cirsoc201/cover';
import type { Fmt } from './format';
import { check, type CheckLine } from './types';

/** Table 20.5.1.3.1: the cover to the stirrup plus the stirrup, at least max(35; db + 5) mm under execution control. */
export function mainCoverCheck(cover: number, stirrupMm: number, db: number, control: boolean, fmt: Fmt): CheckLine {
  const have = cover * 1000 + stirrupMm, need = mainBarCoverMm(db, control);
  return check('rcSheets.v.mainCover', have >= need - 1e-6, { clause: 'Tabla 20.5.1.3.1', demand: `${fmt(have, 0)} mm`, capacity: `≥ ${control ? 'max(35; db + 5)' : 'max(40; db + 10)'} = ${fmt(need, 0)} mm` });
}
