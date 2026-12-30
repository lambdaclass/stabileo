import { BNBC_SET, DS60_SET, E060_SET, NSR10_SET, NTC23_SET, SNI2847_SET } from '../aci318-08/basis';
import { ACI_COLUMN, CIRSOC_COLUMN, type ColumnRow } from '../column-row';
import { CE_SET, EC2_SET, NTC_SET, UK_SET } from '../ec2/basis';
import type { Materials, SheetCode } from '../types';
import { aciRound } from './aci';
import { aci08Round } from './aci08';
import { roundRow } from './design';
import { ec2Round } from './ec2';
import { ringBars } from './geometry';
import { is456Round } from './is456';
import { nbr6118Round } from './nbr6118';
import type { RoundCapacity } from './section';
import type { RoundCode } from './spec';
import { tcvn5574Round } from './tcvn5574';
import { ts500Round } from './ts500';

/** Each sheet code's round columns. */
export const ROUND_CODES: Readonly<Record<SheetCode, RoundCode>> = {
  'cirsoc201-2025': aciRound(CIRSOC_COLUMN), 'aci318-19': aciRound(ACI_COLUMN),
  'en1992-1-1': ec2Round(EC2_SET), 'bs-en1992-1-1': ec2Round(UK_SET), 'ce2021-concrete': ec2Round(CE_SET), 'ntc2018-concrete': ec2Round(NTC_SET),
  'ts500-2000': ts500Round, 'is456-2000': is456Round, 'nbr6118-2023': nbr6118Round, 'tcvn5574-2018': tcvn5574Round,
  'nsr10-c-2010': aci08Round(NSR10_SET), 'ds60-2011': aci08Round(DS60_SET), 'e060-2009': aci08Round(E060_SET),
  'ntc-concreto-2023': aci08Round(NTC23_SET), 'bnbc2020-concrete': aci08Round(BNBC_SET), 'sni2847-2019': aci08Round(SNI2847_SET),
};

/** What an adopted round section carries by its code, its layout as it stands. */
export function roundCapacity(row: Pick<ColumnRow, 'demand' | 'cover' | 'adopted' | 'aggregate' | 'b'>, mat: Materials, code: SheetCode): RoundCapacity {
  const a = row.adopted, c = { mat, cover: row.cover, tieDia: a.tieDia, diameters: [a.corner], ...(row.aggregate !== undefined ? { aggregate: row.aggregate } : {}) };
  return ROUND_CODES[code]({ d: row.demand, c, fmt: String, stack: {} }).capacity(ringBars(row.b, a, row.cover), a);
}

type ColumnRowFn = ReturnType<typeof roundRow>;

/** A code's column row, its round columns designed as such; a layout laid out for the other shape is not taken over. */
export function withRound(code: RoundCode, rectangular: ColumnRowFn): ColumnRowFn {
  const round = roundRow(code);
  return (d, c, a, ...rest) => (d.round ? round(d, c, a?.ring ? a : undefined, ...rest) : rectangular(d, c, a?.ring ? undefined : a, ...rest));
}
