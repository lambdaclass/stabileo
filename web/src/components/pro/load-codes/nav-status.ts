import { ZONE_Z } from '../../../lib/codes/ecuador/nec-spectrum';
import { coloniaVr, type Colonia } from '../../../lib/codes/mexico/ntc-colonias';
import { groupOf } from '../../../lib/codes/mexico/inputs';
import { REGION_SPEED } from '../../../lib/codes/colombia/nsr-wind';
import { municipality } from '../../../lib/codes/colombia/nsr-municipios';

/**
 * The one value the load dialog's section list shows beside wind and seismic for a code with its
 * own inputs: the basic wind speed or the spectral parameter the reader typed, by input field.
 */
type Reading = { symbol: string; field: string; kind: 'speed' | 'plain'; read?: (rec: Record<string, unknown>, all: Readonly<Record<string, unknown>>) => unknown };

const WIND: readonly Reading[] = [
  { symbol: 'vb,0', field: 'vb0', kind: 'speed' },
  { symbol: 'vb,map', field: 'vbMap', kind: 'speed' },
  { symbol: 'V', field: 'V', kind: 'speed' },
  { symbol: 'V', field: 'speed', kind: 'speed' },
  { symbol: 'V', field: 'region', kind: 'speed', read: (rec) => (Object.hasOwn(REGION_SPEED, String(rec.region)) ? REGION_SPEED[rec.region as keyof typeof REGION_SPEED] : undefined) },
  { symbol: 'V0', field: 'v0', kind: 'speed' },
  { symbol: 'VR', field: 'colonia', kind: 'speed', read: (rec, all) => coloniaVr(rec.colonia as Colonia | undefined, groupOf({ codeInputs: all })) },
  { symbol: 'VR', field: 'vr', kind: 'speed' },
];
const SEISMIC: readonly Reading[] = [
  { symbol: 'agR', field: 'agR', kind: 'plain' },
  { symbol: 'SDS', field: 'sds', kind: 'plain', read: (rec) => (rec.spectrum === 'mce' ? (typeof rec.sms === 'number' ? (2 / 3) * rec.sms : undefined) : rec.sds) },
  { symbol: 'SS', field: 'ss', kind: 'plain' },
  { symbol: 'ag', field: 'ag', kind: 'plain' },
  { symbol: 'c', field: 'c', kind: 'plain' },
  { symbol: 'Aa', field: 'aa', kind: 'plain' },
  { symbol: 'Aa', field: 'municipality', kind: 'plain', read: (rec) => municipality(rec.municipality as string | undefined)?.aa },
  { symbol: 'Z', field: 'zone', kind: 'plain', read: (rec) => (typeof rec.region !== 'string' || !Object.hasOwn(ZONE_Z, String(rec.zone)) ? undefined : rec.zone === 'VI' && typeof rec.zVI === 'number' && rec.zVI > ZONE_Z.VI ? rec.zVI : ZONE_Z[rec.zone as keyof typeof ZONE_Z]) },
];

export interface NavStatus { symbol: string; value: number; kind: Reading['kind'] }

export function codeInputStatus(role: 'wind' | 'seismic', input: unknown, all: Readonly<Record<string, unknown>> = {}): NavStatus | null {
  if (!input || typeof input !== 'object') return null;
  const rec = input as Record<string, unknown>;
  for (const r of role === 'wind' ? WIND : SEISMIC) {
    const v = r.read ? r.read(rec, all) : rec[r.field];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) return { symbol: r.symbol, value: v, kind: r.kind };
  }
  return null;
}
