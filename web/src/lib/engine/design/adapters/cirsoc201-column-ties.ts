import { COLUMN_TIE_DIAMETERS, columnTieBarFactor, columnTieSpacing } from '../../../codes/cirsoc201/transverse-spacing';
import type { RegulationEdition } from '../../../codes/regulation';
import { CIRSOC201_DESIGN_EDITION } from '../../codes/argentina/cirsoc201-basis';

export function cirsoc201ColumnTies<Edition extends RegulationEdition>(edition: Edition) {
  return {
    edition,
    barFactor: columnTieBarFactor(edition),
    tieFactor: COLUMN_TIE_DIAMETERS,
    spacing(longDiameterMm: number, tieDiameterMm: number, leastDimension: number) {
      return columnTieSpacing(edition, longDiameterMm, tieDiameterMm, leastDimension);
    },
  } as const;
}

export const columnTies2025 = cirsoc201ColumnTies(CIRSOC201_DESIGN_EDITION);
