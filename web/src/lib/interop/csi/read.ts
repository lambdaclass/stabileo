import { Findings, type ExchangeReport } from '../report';
import type { ExchangeModel } from '../exchange';
import { assembleCsi } from './assemble';
import { parseS2k, rows, type CsiTables } from './tables';
import { csiUnits, parseCurrUnits, SI_UNITS, type CsiUnits } from './units';

/** SAP2000's text file: in the units `PROGRAM CONTROL` gives, kip and inch when it gives none, as SAP2000 assumes. */
export function readSap2000(text: string, fileName = 'SAP2000 model'): { model: ExchangeModel; report: ExchangeReport } {
  const t = parseS2k(text);
  const f = new Findings();
  if (!t.size) throw new Error('not a SAP2000 text file');
  return assembleCsi(t, { program: 'sap2000', file: fileName, units: unitsOf(t, f), findings: f });
}

export function unitsOf(t: CsiTables, f: Findings): CsiUnits {
  const control = rows(t, 'PROGRAM CONTROL')[0];
  const units = control?.CurrUnits ? parseCurrUnits(control.CurrUnits) : null;
  if (units) return units;
  f.approximated('csi.defaultUnits', { units: control?.CurrUnits ?? 'Kip, in, F' });
  return csiUnits('Kip', 'in', 'F') ?? SI_UNITS;
}
