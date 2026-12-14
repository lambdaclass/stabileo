import { msg, type EngineMessage } from '../codes/message';
import { clause, type ClauseRef, type RegulationEdition } from '../codes/regulation';

export type CutoffLegality = 'notInTension' | 'lowShear' | 'doubleArea' | 'extraStirrups' | 'illegal';

export interface Cutoff {
  /** Position where the steel is theoretically no longer needed, m. */
  theoretical?: number;
  /** Position after the §9.7.3.3 extension, m — where the bar actually stops. */
  actual: number;
  /** Which §9.7.3.5 provision legalises terminating here. */
  legality: CutoffLegality;
  /** Set when `legality === 'extraStirrups'`: the required extra stirrup zone. */
  extraStirrups?: { length: number; maxSpacing: number; minAvOverS: number };
  refs: ClauseRef[];
  note: EngineMessage;
}

/** The larger |V| of the two stations either side of x: between samples the shear is not known to be lower. None read, none allowed. */
export function cutoffStations<T extends { x: number }>(stations: readonly T[], x: number): T[] {
  let before = -Infinity, after = Infinity;
  for (const station of stations) {
    if (station.x <= x) before = Math.max(before, station.x);
    if (station.x >= x) after = Math.min(after, station.x);
  }
  if (!Number.isFinite(before) || !Number.isFinite(after)) return [];
  return stations.filter(station => station.x === before || station.x === after);
}

const CUT_TOL = 1e-9;

export function cutoffPosition(theoretical: number, d: number, diameterMm: number, towardEnd: boolean): number {
  const extension = Math.max(d, 12 * diameterMm / 1000);
  return towardEnd ? theoretical + extension : theoretical - extension;
}

/**
 * Apply §9.7.3.3 (extend by max(d, 12·d_b)) and test §9.7.3.5.
 *
 * When no provision of §9.7.3.5 is satisfied the cut-off is declared `illegal` and the
 * caller runs the bar through instead. Moving the cut-off to somewhere convenient would
 * be inventing a design.
 */
export function evaluateCutoff(opts: {
  theoretical: number;
  placedAt?: number;
  d: number;
  diameterMm: number;
  stations: readonly { x: number; v: number }[];
  /** Design shear strength φVn, kN. */
  vn: number;
  b: number;
  fy: number;
  /** True when the continuing bars provide at least twice the area required here. */
  continuingDoubleArea: boolean;
  /** True when the cut-off point lies in a flexural tension zone. */
  inTensionZone: boolean;
  edition: RegulationEdition;
  towardEnd: boolean;
}): Cutoff {
  const ext = Math.max(opts.d, 12 * opts.diameterMm / 1000);
  const actual = opts.placedAt ?? cutoffPosition(opts.theoretical, opts.d, opts.diameterMm, opts.towardEnd);
  const c = (id: string) => clause('cirsoc-201', opts.edition, id);
  const baseRefs = [c('9.7.3.3')];

  const required = cutoffPosition(opts.theoretical, opts.d, opts.diameterMm, opts.towardEnd);
  if (!(Number.isFinite(actual) && Number.isFinite(required) && (opts.towardEnd ? actual >= required - CUT_TOL : actual <= required + CUT_TOL))) {
    return { theoretical: opts.theoretical, actual, legality: 'illegal', refs: baseRefs, note: msg('rcSheets.cut.extension', { mm: ext * 1000 }) };
  }
  if (!opts.inTensionZone) {
    return {
      theoretical: opts.theoretical, actual, legality: 'notInTension', refs: baseRefs,
      note: msg('rcSheets.cut.noTension', { mm: ext * 1000 }),
    };
  }

  const stations = cutoffStations(opts.stations, actual);
  const vu = stations.length ? Math.max(...stations.map(s => Math.abs(s.v))) : Infinity;
  const refs = [...baseRefs, c('9.7.3.5')];

  if (!(opts.vn > 0 && Number.isFinite(opts.vn) && Number.isFinite(vu))) {
    return { theoretical: opts.theoretical, actual, legality: 'illegal', refs, note: msg('rcSheets.cut.unavailable') };
  }
  if (vu <= (2 / 3) * opts.vn) {
    return {
      theoretical: opts.theoretical, actual, legality: 'lowShear', refs,
      note: msg('rcSheets.cut.lowShear', { vu, limit: (2 / 3) * opts.vn }),
    };
  }
  if (opts.diameterMm <= 32 && opts.continuingDoubleArea && vu <= 0.75 * opts.vn) {
    return {
      theoretical: opts.theoretical, actual, legality: 'doubleArea', refs,
      note: msg('rcSheets.cut.doubleArea', { dia: opts.diameterMm, vu, limit: 0.75 * opts.vn }),
    };
  }

  // (c) — extra stirrups over (3/4)d, Av >= 0.41 bw s / fyt, s <= d/(8 βb).
  // βb is the ratio of the area cut off to the total; with the conservative βb = 1 the
  // spacing limit is d/8, which is the tightest the clause can demand.
  const zone = 0.75 * opts.d;
  const maxSpacing = opts.d / 8;
  const minAvOverS = 0.41 * opts.b / opts.fy;
  return {
    theoretical: opts.theoretical, actual, legality: 'extraStirrups',
    extraStirrups: { length: zone, maxSpacing, minAvOverS },
    refs,
    note: msg('rcSheets.cut.extra', { vu, length: zone * 1000, spacing: maxSpacing * 1000, area: minAvOverS, beta: 1 }),
  };
}
