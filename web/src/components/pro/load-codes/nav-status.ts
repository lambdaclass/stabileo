import { ZONE_Z } from '../../../lib/codes/ecuador/nec-spectrum';
import { coloniaVr, type Colonia } from '../../../lib/codes/mexico/ntc-colonias';
import { groupOf } from '../../../lib/codes/mexico/inputs';
import { REGION_SPEED } from '../../../lib/codes/colombia/nsr-wind';
import { municipality } from '../../../lib/codes/colombia/nsr-municipios';
import { BASIC_SPEEDS } from '../../../lib/codes/india/inputs';
import { cityOf } from '../../../lib/codes/india/is-wind';
import { ZONE_FACTOR as IS_ZONE_FACTOR, townZone } from '../../../lib/codes/india/is-spectrum';
import { ZONE_Z as PE_ZONE_Z } from '../../../lib/codes/peru/e030-spectrum';
import { district as peDistrict } from '../../../lib/codes/peru/e030-districts';
import { place as bdPlace } from '../../../lib/codes/bangladesh/places';
import { ZONE_Z as BD_ZONE_Z } from '../../../lib/codes/bangladesh/bnbc-spectrum';
import { basicSpeed as pkSpeed } from '../../../lib/codes/pakistan/bcp-wind';
import { basicSpeed as clSpeed } from '../../../lib/codes/chile/nch432-wind';
import { CL_ADAPTER, windInputOf as clWindInput, type ClWindInput } from '../../../lib/codes/chile/inputs';
import { ZONE_AR } from '../../../lib/codes/chile/nch2369-tables';
import { ZONE_A0 } from '../../../lib/codes/chile/nch433-spectrum';
import { comuna } from '../../../lib/codes/chile/nch433-comunas';
import { basicSpeed as boSpeed } from '../../../lib/codes/bolivia/nb-wind';
import { townOf as boTown } from '../../../lib/codes/bolivia/nbds-towns';
import { seismicPlaceOf as vnSeismicPlace, windPlaceOf as vnWindPlace } from '../../../lib/codes/vietnam/places';

/**
 * The one value the load dialog's section list shows beside wind and seismic for a code with its
 * own inputs: the basic wind speed or the spectral parameter the reader typed, by input field.
 */
type Reading = { symbol: string; field: string; kind: 'speed' | 'plain'; read?: (rec: Record<string, unknown>, all: Readonly<Record<string, unknown>>) => unknown };

const WIND: readonly Reading[] = [
  { symbol: 'V', field: 'location', kind: 'speed', read: (rec) => bdPlace(typeof rec.location === 'string' ? rec.location : undefined)?.v },
  { symbol: 'V', field: 'speedRegion', kind: 'speed', read: (rec) => (rec.speedRegion === 'interior' || rec.speedRegion === 'coast' ? pkSpeed({ speedRegion: rec.speedRegion })?.v : undefined) },
  { symbol: 'V', field: 'latitudeS', kind: 'speed', read: (rec, all) => clSpeed(rec === all[CL_ADAPTER.wind] ? clWindInput({ codeInputs: all }) : (rec as ClWindInput))?.v },
  { symbol: 'V', field: 'windCity', kind: 'speed', read: (rec) => (typeof rec.windCity === 'string' ? boSpeed({ windCity: rec.windCity }) : undefined) },
  { symbol: 'V3s,50', field: 'windPlace', kind: 'speed', read: (rec) => vnWindPlace(typeof rec.windPlace === 'string' ? rec.windPlace : undefined)?.v3s50 },
  { symbol: 'W0', field: 'w0', kind: 'plain', read: (rec) => (rec.windPlace === undefined ? rec.w0 : undefined) },
  { symbol: 'vb,0', field: 'vb0', kind: 'speed' },
  { symbol: 'vb,map', field: 'vbMap', kind: 'speed' },
  { symbol: 'V', field: 'V', kind: 'speed' },
  { symbol: 'V', field: 'speed', kind: 'speed' },
  { symbol: 'V', field: 'region', kind: 'speed', read: (rec) => (Object.hasOwn(REGION_SPEED, String(rec.region)) ? REGION_SPEED[rec.region as keyof typeof REGION_SPEED] : undefined) },
  { symbol: 'V0', field: 'v0', kind: 'speed' },
  { symbol: 'VR', field: 'colonia', kind: 'speed', read: (rec, all) => coloniaVr(rec.colonia as Colonia | undefined, groupOf({ codeInputs: all })) },
  { symbol: 'VR', field: 'vr', kind: 'speed' },
  { symbol: 'Vb', field: 'city', kind: 'speed', read: (rec) => cityOf(typeof rec.city === 'string' ? rec.city : undefined) },
  { symbol: 'Vb', field: 'zone', kind: 'speed', read: (rec) => (rec.city === undefined && BASIC_SPEEDS.includes(rec.zone as never) ? rec.zone : undefined) },
  { symbol: 'V', field: 'speedKmh', kind: 'speed', read: (rec) => (typeof rec.speedKmh === 'number' ? rec.speedKmh / 3.6 : undefined) },
];
const SEISMIC: readonly Reading[] = [
  { symbol: 'Z', field: 'location', kind: 'plain', read: (rec) => bdPlace(typeof rec.location === 'string' ? rec.location : undefined)?.z },
  { symbol: 'Z', field: 'bnbcZone', kind: 'plain', read: (rec) => (rec.location === undefined && Object.hasOwn(BD_ZONE_Z, String(rec.bnbcZone)) ? BD_ZONE_Z[rec.bnbcZone as keyof typeof BD_ZONE_Z] : undefined) },
  { symbol: 'Ar', field: 'comuna', kind: 'plain', read: (rec, all) => { const c = rec === all[CL_ADAPTER.industrial] ? comuna(typeof rec.comuna === 'string' ? rec.comuna : undefined) : undefined; return c && ZONE_AR[c.zone]; } },
  { symbol: 'Ar', field: 'nchZone', kind: 'plain', read: (rec, all) => (rec === all[CL_ADAPTER.industrial] && rec.comuna === undefined && Object.hasOwn(ZONE_AR, String(rec.nchZone)) ? ZONE_AR[rec.nchZone as keyof typeof ZONE_AR] : undefined) },
  { symbol: 'A0', field: 'comuna', kind: 'plain', read: (rec) => { const c = comuna(typeof rec.comuna === 'string' ? rec.comuna : undefined); return c && ZONE_A0[c.zone]; } },
  { symbol: 'A0', field: 'nchZone', kind: 'plain', read: (rec) => (rec.comuna === undefined && Object.hasOwn(ZONE_A0, String(rec.nchZone)) ? ZONE_A0[rec.nchZone as keyof typeof ZONE_A0] : undefined) },
  { symbol: 'S0', field: 'nbdsTown', kind: 'plain', read: (rec) => boTown(typeof rec.nbdsTown === 'string' ? rec.nbdsTown : undefined)?.s0 },
  { symbol: 'S0', field: 's0', kind: 'plain', read: (rec) => (rec.nbdsTown === undefined ? rec.s0 : undefined) },
  { symbol: 'agR', field: 'seismicPlace', kind: 'plain', read: (rec) => vnSeismicPlace(typeof rec.seismicPlace === 'string' ? rec.seismicPlace : undefined)?.agR },
  { symbol: 'agR', field: 'agR', kind: 'plain' },
  { symbol: 'SDS', field: 'sds', kind: 'plain', read: (rec) => (rec.spectrum === 'mce' ? (typeof rec.sms === 'number' ? (2 / 3) * rec.sms : undefined) : rec.sds) },
  { symbol: 'SS', field: 'ss', kind: 'plain' },
  { symbol: 'ag', field: 'ag', kind: 'plain' },
  { symbol: 'c', field: 'c', kind: 'plain' },
  { symbol: 'Aa', field: 'aa', kind: 'plain' },
  { symbol: 'Aa', field: 'municipality', kind: 'plain', read: (rec) => municipality(rec.municipality as string | undefined)?.aa },
  { symbol: 'Z', field: 'zone', kind: 'plain', read: (rec) => (typeof rec.region !== 'string' || !Object.hasOwn(ZONE_Z, String(rec.zone)) ? undefined : rec.zone === 'VI' && typeof rec.zVI === 'number' && rec.zVI > ZONE_Z.VI ? rec.zVI : ZONE_Z[rec.zone as keyof typeof ZONE_Z]) },
  { symbol: 'Z', field: 'town', kind: 'plain', read: (rec) => { const z = townZone(typeof rec.town === 'string' ? rec.town : undefined); return z && IS_ZONE_FACTOR[z]; } },
  { symbol: 'Z', field: 'district', kind: 'plain', read: (rec) => { const d = peDistrict(rec.district as string | undefined); return d && PE_ZONE_Z[d.zone]; } },
  { symbol: 'Z', field: 'zone', kind: 'plain', read: (rec) => (rec.region === undefined && rec.district === undefined && typeof rec.zone === 'number' && Object.hasOwn(PE_ZONE_Z, String(rec.zone)) ? PE_ZONE_Z[rec.zone as keyof typeof PE_ZONE_Z] : undefined) },
  { symbol: 'Z', field: 'seismicZone', kind: 'plain', read: (rec) => (rec.town === undefined && Object.hasOwn(IS_ZONE_FACTOR, String(rec.seismicZone)) ? IS_ZONE_FACTOR[rec.seismicZone as keyof typeof IS_ZONE_FACTOR] : undefined) },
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
