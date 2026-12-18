import { AiActionError } from './capabilities/limits';
import { tp } from '../i18n';
import type { Enclosure, Exposure } from '../codes/cirsoc102/wind';
import type { DestinationGroup, SeismicZone, SiteClass } from '../codes/cirsoc103/spectrum';

/** Where a building stands, as the wind and the earthquake read it. */
export interface Site {
  /** The place as named: a city, a town, an address. */
  place: string;
  /** CIRSOC 102-2025 basic wind speed V, m/s (Figura 1A). */
  windSpeed: number;
  exposure: Exposure;
  enclosure: Enclosure;
  altitudeM: number;
  /** INPRES-CIRSOC 103 seismic zone, 0 to 4. */
  seismicZone: SeismicZone;
  siteClass: SiteClass;
  group: DestinationGroup;
}

export const EXPOSURES: readonly Exposure[] = ['B', 'C', 'D'];
export const ENCLOSURES: readonly Enclosure[] = ['enclosed', 'partiallyEnclosed'];
export const SITE_CLASSES: readonly SiteClass[] = ['SA', 'SB', 'SC', 'SD', 'SE'];
export const GROUPS: readonly DestinationGroup[] = ['Ao', 'A', 'B', 'C'];
export const WIND_SPEED_RANGE: readonly [number, number] = [20, 85];

const fail = (detail: string): never => { throw new AiActionError(tp('ai.bld.bad', { detail })); };

function pick<T extends string>(v: unknown, options: readonly T[], name: string, fallback: T): T {
  if (v === undefined || v === null || v === '') return fallback;
  if (typeof v !== 'string' || !(options as readonly string[]).includes(v)) fail(`site.${name} must be one of ${options.join(', ')}`);
  return v as T;
}

function number(v: unknown, name: string, fallback?: number): number {
  if ((v === undefined || v === null) && fallback !== undefined) return fallback;
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(`site.${name} must be a number`);
  return v as number;
}

/** The site of a tool call, or undefined when the call gives none. */
export function parseSite(v: unknown): Site | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'object' || Array.isArray(v)) fail('site must be an object');
  const o = v as Record<string, unknown>;
  const place = typeof o.place === 'string' ? o.place.trim() : '';
  if (!place) fail('site.place is required');
  const windSpeed = number(o.wind_speed_m_s, 'wind_speed_m_s');
  if (windSpeed < WIND_SPEED_RANGE[0] || windSpeed > WIND_SPEED_RANGE[1]) fail(`site.wind_speed_m_s must be between ${WIND_SPEED_RANGE[0]} and ${WIND_SPEED_RANGE[1]}`);
  const zone = number(o.seismic_zone, 'seismic_zone');
  if (!Number.isInteger(zone) || zone < 0 || zone > 4) fail('site.seismic_zone must be 0, 1, 2, 3 or 4');
  const altitudeM = number(o.altitude_m, 'altitude_m', 0);
  if (altitudeM < 0 || altitudeM > 5000) fail('site.altitude_m must be between 0 and 5000');
  return {
    place,
    windSpeed,
    exposure: pick(o.exposure, EXPOSURES, 'exposure', 'C'),
    enclosure: pick(o.enclosure, ENCLOSURES, 'enclosure', 'enclosed'),
    altitudeM,
    seismicZone: zone as SeismicZone,
    siteClass: pick(o.soil, SITE_CLASSES, 'soil', 'SD'),
    group: pick(o.group, GROUPS, 'group', 'B'),
  };
}

/** The site as a tool takes it, for the AI to fill from the codes' maps. */
export const SITE_SCHEMA = {
  type: 'object',
  description: 'Where the building stands: it sets the wind (CIRSOC 102-2025) and the earthquake (INPRES-CIRSOC 103-2018) the app generates. Give it whenever the place is known, reading each value off the codes for that place. Leave it out only when nobody said where; the model then carries gravity loads alone',
  properties: {
    place: { type: 'string', description: 'The place as the person named it: city and province, e.g. "Rosario, Santa Fe"' },
    wind_speed_m_s: { type: 'number', description: 'Basic wind speed V, m/s, from CIRSOC 102-2025 Figura 1A for the place (e.g. Buenos Aires 45). The person sees it marked as your reading, to check on the map' },
    exposure: { type: 'string', enum: [...EXPOSURES], description: 'Terrain exposure, §1.6.3: B urban or wooded with closely spaced obstructions; C open terrain with scattered obstructions (the usual industrial park or rural site); D flat unobstructed coast. Default C' },
    enclosure: { type: 'string', enum: [...ENCLOSURES], description: 'enclosed: cladding all round, the usual shed; partiallyEnclosed: a large opening on one wall (a gate left open, an open front). Default enclosed' },
    altitude_m: { type: 'number', description: 'Site altitude above sea level, m (K_e, §1.12). Default 0' },
    seismic_zone: { type: 'integer', enum: [0, 1, 2, 3, 4], description: 'INPRES-CIRSOC 103 zone of the department, Anexo A (e.g. Buenos Aires 0, Mendoza and San Juan 4). The person sees it marked as your reading' },
    soil: { type: 'string', enum: [...SITE_CLASSES], description: 'Site class, Tabla 2.2: SD stiff soil unless the soil study says otherwise. Default SD' },
    group: { type: 'string', enum: [...GROUPS], description: 'Destination group, §2.4: B for an industrial or storage building (default), A for essential or crowded buildings' },
  },
  required: ['place', 'wind_speed_m_s', 'seismic_zone'],
} as const;
