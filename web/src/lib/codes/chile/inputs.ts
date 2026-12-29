import type { LoadPlanInput } from '../../engine/loads/load-plan';
import type { WindCaseSet } from '../../engine/loads/wind-cases';
import type { Enclosure, Exposure } from '../cirsoc102/wind';
import type { Joints } from './nch2369-tables';
import type { RoofExposure, SnowTerrain, ThermalCondition } from '../cirsoc104/snow';

export const CL_ADAPTER = {
  basis: 'nch3171-basis',
  loads: 'nch1537-loads',
  wind: 'nch432-wind',
  snow: 'nch431-snow',
  seismic: 'nch433-seismic',
  industrial: 'nch2369-seismic',
} as const;

/** The occupancy category of NCh 433 Table 3, which NCh 431 and NCh 432 share. */
export type Category = 'I' | 'II' | 'III' | 'IV';
export const CATEGORIES: readonly Category[] = ['I', 'II', 'III', 'IV'];
export interface ClBasisInput { category?: Category }
export const BASIS_DEFAULTS = { category: 'II' as Category };

/** NCh 432 Table 1: the zones of the continent, read from latitude and altitude, and its islands and Antarctica. */
export type WindPlace = 'continent' | 'easterIsland' | 'juanFernandez' | 'antarctica' | 'site';
export const WIND_PLACES: readonly WindPlace[] = ['continent', 'easterIsland', 'juanFernandez', 'antarctica', 'site'];
export type ClEnclosure = Exclude<Enclosure, 'open'>;
export const CL_ENCLOSURES: readonly ClEnclosure[] = ['enclosed', 'partiallyEnclosed', 'partiallyOpen'];
export const CL_EXPOSURES: readonly Exposure[] = ['B', 'C', 'D'];
export interface ClWindInput {
  place?: WindPlace;
  /** Degrees south, positive. */
  latitudeS?: number;
  altitudeM?: number;
  /** m/s, read only for a site study. */
  V?: number;
  exposure?: Exposure;
  kzt?: number;
  /** Ke of Table 4 from the altitude; otherwise 1, as 5.7 permits. */
  useKe?: boolean;
  enclosure?: ClEnclosure;
  directions?: { x: boolean; y: boolean };
  caseSet?: WindCaseSet;
  roofSlopeDeg?: number;
}
export const WIND_DEFAULTS = { place: 'continent' as WindPlace, exposure: 'C' as Exposure, kzt: 1, enclosure: 'enclosed' as ClEnclosure, caseSet: 'all' as WindCaseSet };

/** A pitched roof is read from the model: one slope, two, a hip or several ridges. */
export type SnowRoof = 'pitched' | 'curved' | 'dome';
export const SNOW_ROOFS: readonly SnowRoof[] = ['pitched', 'curved', 'dome'];
export interface ClSnowInput {
  latitudeS?: number;
  altitudeM?: number;
  /** On the coast, where Table 1 takes no snow below 300 m between 32° and 42°. */
  coast?: boolean;
  /** pg of a site study, kN/m²; it goes before Table 1. */
  pg?: number;
  terrain?: Exclude<SnowTerrain, 'A'>;
  exposure?: RoofExposure;
  thermal?: ThermalCondition;
  roof?: SnowRoof;
  slippery?: boolean;
  /** The rafters are prismatic members simply supported from the ridge to the eave (8.2). */
  simpleRafters?: boolean;
  /** A curved roof with the ground or another roof within 0,91 m of its eaves (8.3). */
  abutting?: boolean;
}
export const SNOW_TERRAINS = ['B', 'C', 'D', 'aboveTreeline'] as const;
export const SNOW_EXPOSURES: readonly RoofExposure[] = ['full', 'partial', 'sheltered'];
export const SNOW_THERMALS: readonly ThermalCondition[] = ['normal', 'coldVentilated', 'unheated', 'greenhouse'];
export const SNOW_DEFAULTS = {
  terrain: 'C' as Exclude<SnowTerrain, 'A'>, exposure: 'partial' as RoofExposure, thermal: 'normal' as ThermalCondition, roof: 'pitched' as SnowRoof, slippery: false, simpleRafters: false,
};

export type Zone = 1 | 2 | 3;
export const ZONES: readonly Zone[] = [1, 2, 3];
export type Site = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export const SITES: readonly Site[] = ['A', 'B', 'C', 'D', 'E', 'F'];
export interface ClSeismicInput {
  /** A commune of Table 1, as `region/commune`: it fixes the zone. */
  comuna?: string;
  nchZone?: Zone;
  site?: Site;
  system?: string;
  systemY?: string;
  /** The period of the mode with the largest translational mass in each direction, s (6.2.3). */
  tx?: number;
  ty?: number;
  /** One storey with a diaphragm, whose seismic coefficient 6.2.7 takes at 80 %. */
  diaphragm?: boolean;
  /** People or goods usually crowd the floors: half the live load weighs in the mass (5.5.1). Absent, the occupancy says it. */
  crowded?: boolean;
  directions?: { x: boolean; y: boolean };
}
/** NCh 2369: industrial structures. */
export interface ClIndustrialInput {
  comuna?: string;
  nchZone?: Zone;
  site?: Site;
  system?: string;
  systemY?: string;
  /** Joints of a steel structure, which fix its damping. */
  joints?: Joints;
  tx?: number;
  ty?: number;
  /** Warehouses, archives and slow storage: half the live load goes with the earthquake (5.1.2). Absent, the occupancy says it. */
  storage?: boolean;
  /** Marine structures of categories III and IV and power plants, which 5.13 leaves without a maximum shear. */
  uncapped?: boolean;
  directions?: { x: boolean; y: boolean };
}
export const INDUSTRIAL_DEFAULTS = { site: 'D' as Site, system: 'steelMoment', joints: 'welded' as Joints };

export const SEISMIC_DEFAULTS = { site: 'D' as Site, system: 'rcSpecialWalls' };

export function codeInput<T>(input: Pick<LoadPlanInput, 'codeInputs'>, adapterId: string): T {
  return ((input.codeInputs?.[adapterId] as T | undefined) ?? {}) as T;
}

type WithInputs = Pick<LoadPlanInput, 'codeInputs'>;
const placed = <T extends { latitudeS?: number; altitudeM?: number }>(own: T, other: { latitudeS?: number; altitudeM?: number }): T =>
  ({ ...own, latitudeS: own.latitudeS ?? other.latitudeS, altitudeM: own.altitudeM ?? other.altitudeM });
/** Wind and snow stand on the same site: the latitude and altitude typed for one serve the other. */
export const windInputOf = (input: WithInputs): ClWindInput => placed(codeInput<ClWindInput>(input, CL_ADAPTER.wind), codeInput<ClSnowInput>(input, CL_ADAPTER.snow));
export const snowInputOf = (input: WithInputs): ClSnowInput => placed(codeInput<ClSnowInput>(input, CL_ADAPTER.snow), codeInput<ClWindInput>(input, CL_ADAPTER.wind));

/** The category stated in the combinations pane; one the code does not have reads as II here, and the plans refuse it. */
export function categoryOf(input?: Pick<LoadPlanInput, 'codeInputs'>): Category {
  const c = input ? codeInput<ClBasisInput>(input, CL_ADAPTER.basis).category : undefined;
  return c !== undefined && CATEGORIES.includes(c) ? c : BASIS_DEFAULTS.category;
}
