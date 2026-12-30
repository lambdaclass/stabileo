import type { ColumnContext } from '../column-row';
import { CRITERION } from '../criteria';
import type { Fmt } from '../format';
import type { ColumnAdopted, Step } from '../types';
import { discShear } from './geometry';
import type { RoundSpec } from './spec';

/** The least clear distance between turns where the code gives none: concrete with its aggregate has to pass. */
const TURN_ROOM = 0.025;

/** The rectangle that stands for the disc in shear, as the sheets print it. */
export const rectangleStep = (D: number, cover: number, fmt: Fmt) => (a: ColumnAdopted): Step => {
  const s = discShear(D, a, cover);
  return { label: 'rcSheets.round.s.shearSection', formula: `d = D/2 + 2·rs/π; bw = A(d)/d; Asw = 0.85·2·Ab (${CRITERION})`, value: `${fmt(s.bw * 100, 1)} × ${fmt(s.d * 100, 1)} cm` };
};

/** A spiral a code gives no strength for: hoops at its pitch, with room for the aggregate between turns. */
export const spiralAsHoops = (c: ColumnContext, ties: RoundSpec['ties']): RoundSpec['spiral'] => ({
  least: ties.least, clause: ties.mostClause, rangeText: `max(25 mm; 4/3·dagg) ≤ p − Ø; ${ties.mostText.replace(/^s /, 'p ')}`,
  range: (dia, tie) => [Math.max(TURN_ROOM, ((4 / 3) * (c.aggregate ?? 0)) / 1000) + tie / 1000, ties.most(dia, tie)],
});
