/**
 * CIRSOC 101-2025 — imposed (live) loads.
 *
 * Table 4.1  minimum uniform and concentrated imposed loads by occupancy
 * §4.3.2      the partition live load ("sobrecarga de repartición")
 * §4.7.2      live-load reduction, Eq. (4.1), with K_LL from Table 4.2
 * §4.7.3–4.7.6 the limits on that reduction
 * §4.8        minimum roof imposed loads
 *
 * Table 4.1 lives in its code profile, `code-profiles/profiles/loads/cirsoc-101-2025.json`,
 * transcribed cell by cell from the normative column of the official text (Edición Julio
 * 2025, pp. 78–95). Where Table 4.1 refers the reader to an article instead of giving a
 * number, the row records that rather than inventing a value.
 *
 * This replaces the single free-typed `occupancyQ` the app used to accept. Manual loads
 * remain fully supported — this is an additional, code-grounded path, not a replacement
 * for engineering judgement.
 *
 * Pure: no store, no runes.
 */

import { clause, type ClauseRef } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import { unifiedPlates } from '../../features';
import { loadsProfile } from '../../code-profiles/registry';
import { occupancyEntries } from '../../code-profiles/adapters/occupancies';

const T41 = clause('cirsoc-101', '2025', 'Tabla 4.1',
  'sobrecargas mínimas uniformemente distribuidas y concentradas');

export type OccupancyCategory =
  | 'residential' | 'office' | 'commercial' | 'education' | 'health' | 'assembly'
  | 'industrial' | 'storage' | 'parking' | 'roof' | 'circulation' | 'other';

/**
 * What kind of occupancy this is, where the distinction changes a factor.
 *
 * This replaces a regex over the Spanish label. `/garaje/i` matched both `garaje_autos`
 * and `garaje_camiones`, so a truck garage was being handed the §4.7.5 twenty-percent
 * reduction that the clause grants only to *passenger vehicle* garages — and it stopped
 * working entirely the moment the label was translated.
 */
export type AssemblyKind =
  /** §4.7.5: passenger vehicle garages, the only garages the 20 % reduction covers. */
  | 'passengerGarage'
  /** Trucks and buses. Excluded from the reduction; Table 4.1 cross-references §4.10. */
  | 'truckGarage'
  /** Places of public assembly. Blocks both the reduction and Exception 1. */
  | 'publicAssembly';

export interface OccupancyEntry {
  key: string;
  /**
   * i18n key of the Table 4.1 row label.
   *
   * The table's text lives in the locale files, not here: this module is pure and must not
   * reach the i18n store, and the label appears in the UI, the report and the XLSX sheet
   * with three different width budgets.
   */
  labelKey: string;
  category: OccupancyCategory;
  /** Uniform imposed load Lo, kN/m². Null when Table 4.1 refers to an article instead. */
  uniformKNm2: number | null;
  /** Concentrated imposed load, kN. Null when the table gives none. */
  concentratedKN: number | null;
  concentratedRule?: string;
  /**
   * True for garages and places of public assembly. Blocks the §2.3.2 Exception 1
   * reduced L factor and, separately, blocks the §4.7.5 live-load reduction.
   */
  garageOrPublicAssembly?: boolean;
  /** Which kind, where the clause treats them differently. Set iff the flag above is. */
  assemblyKind?: AssemblyKind;
  /** Table 4.1 sends the reader elsewhere; recorded verbatim so the UI can say so. */
  seeArticle?: string;
  /**
   * Table 4.1 note (a) — §4.7 does not permit the reduction for this occupancy.
   *
   * Separate from `garageOrPublicAssembly`, which was carrying the whole of note (a)
   * while covering only two of the occupancies that print it. Most of the rest are over
   * 5 kN/m² and are already stopped by §4.7.3, so this changes no number today — it
   * stops the NEXT row from being added without its footnote.
   */
  noReduction?: boolean;
  refs: ClauseRef[];
}

const e = (
  key: string, category: OccupancyCategory,
  uniformKNm2: number | null, concentratedKN: number | null = null,
  extra: Partial<OccupancyEntry> = {},
): OccupancyEntry => ({
  key, labelKey: `loads.occupancy.${key}`, category, uniformKNm2, concentratedKN,
  refs: [T41], ...extra,
});

export const OCCUPANCY_TABLE_2025: readonly OccupancyEntry[] = unifiedPlates()
  ? Object.freeze(occupancyEntries(loadsProfile('cirsoc-101-2025')))
  : Object.freeze([
    e('archivos', 'office', 7.0),

    e('reunion_asientos_fijos', 'assembly', 3.0, null, { garageOrPublicAssembly: true, assemblyKind: 'publicAssembly' }),
    e('reunion_vestibulos', 'assembly', 5.0, null, { garageOrPublicAssembly: true, assemblyKind: 'publicAssembly' }),
    e('reunion_asientos_moviles', 'assembly', 5.0, null, { garageOrPublicAssembly: true, assemblyKind: 'publicAssembly' }),
    e('reunion_plataformas', 'assembly', 5.0, null, { garageOrPublicAssembly: true, assemblyKind: 'publicAssembly' }),
    e('reunion_escenarios', 'assembly', 7.0, null, { garageOrPublicAssembly: true, assemblyKind: 'publicAssembly' }),
    e('reunion_proyeccion', 'assembly', 5.0, null, { garageOrPublicAssembly: true, assemblyKind: 'publicAssembly' }),
    e('reunion_otras', 'assembly', 5.0, null, { garageOrPublicAssembly: true, assemblyKind: 'publicAssembly' }),

    e('azotea_publica', 'roof', 5.0, null, { garageOrPublicAssembly: true, assemblyKind: 'publicAssembly' }),
    e('azotea_privada', 'roof', 3.0),
    e('azotea_inaccesible', 'roof', 1.0),

    e('balcon_vivienda', 'residential', 5.0),
    e('balcon_casa_pequena', 'residential', 3.0),
    e('balcon_otros', 'residential', null, null,
      { seeArticle: '4.11' }),

    e('bano_vivienda', 'residential', 2.0),
    e('bano_otros', 'other', 3.0),

    e('biblioteca_lectura', 'education', 3.0, 4.5),
    e('biblioteca_deposito', 'education', 7.0, 4.5, { noReduction: true }),
    e('biblioteca_pasillos_sup', 'circulation', 4.0, 4.5),
    e('biblioteca_pasillos_pb', 'circulation', 5.0, 4.5),

    e('cielorraso_liviano', 'storage', 1.0),
    e('cielorraso_ocasional', 'storage', 0.5),
    e('cielorraso_mantenimiento', 'other', null, 1.0),

    e('cocina_vivienda', 'residential', 2.0),
    e('cocina_otros', 'other', 4.0),

    e('comercio_minorista_pb', 'commercial', 5.0, 4.5),
    e('comercio_minorista_sup', 'commercial', 4.0, 4.5),
    e('comercio_mayorista', 'commercial', 6.0, 4.5, { noReduction: true }),

    e('cuarto_maquinas', 'industrial', 7.5),

    e('cubierta_usual', 'roof', 1.0),
    e('cubierta_jardin', 'roof', 5.0),
    e('cubierta_toldos', 'roof', 0.25, null,
      { seeArticle: 'no reducible', noReduction: true }),
    e('cubierta_cerramiento', 'roof', 0.25, 1.0,
      { seeArticle: 'no reducible', noReduction: true }),
    e('cubierta_otras', 'roof', 1.0),

    e('deposito_liviano', 'storage', 6.0, null, { noReduction: true }),
    e('deposito_pesado', 'storage', 12.0, null,
      { seeArticle: '4.13', noReduction: true }),

    e('escalera_privada', 'circulation', 2.0, null, { concentratedRule: 'Tabla 4.1 (j)' }),
    e('escalera_otros', 'circulation', 5.0, null, { concentratedRule: 'Tabla 4.1 (j, r)' }),

    e('escotillas', 'other', null, 1.0),

    e('escuela_aulas', 'education', 3.0, 4.5),
    e('escuela_pasillos_sup', 'circulation', 4.0, 4.5),
    e('escuela_pasillos_pb', 'circulation', 5.0, 4.5),

    e('entrepiso_liviano', 'other', null, 1.0),

    e('garaje_autos', 'parking', 2.0, null, { garageOrPublicAssembly: true, assemblyKind: 'passengerGarage', concentratedRule: '4.10.1', refs: [T41, clause('cirsoc-101', '2025', '4.10.1', 'sobrecargas para cocheras de automóviles')] }),
    e('garaje_camiones', 'parking', null, null,
      { garageOrPublicAssembly: true, assemblyKind: 'truckGarage', seeArticle: '4.10.3' }),

    e('hospital_habitaciones', 'health', 2.0, 4.5),
    e('hospital_quirofanos', 'health', 3.0, 4.5),
    e('hospital_corredores', 'circulation', 4.0, 4.5),

    e('oficina', 'office', 2.5, 9.0),
    e('oficina_corredores_sup', 'circulation', 4.0, 9.0),
    e('oficina_corredores_pb', 'circulation', 5.0, 9.0),

    e('vivienda', 'residential', 2.0),
    e('vivienda_dormitorio', 'residential', 2.0),

    e('fabrica_liviana', 'industrial', 6.0, 9.0, { seeArticle: '4.12.1', noReduction: true }),
    e('fabrica_pesada', 'industrial', 12.0, 14.0, { seeArticle: '4.12.1', noReduction: true }),
  ]);

export function findOccupancy(key: string): OccupancyEntry | undefined {
  return OCCUPANCY_TABLE_2025.find((o) => o.key === key);
}

// ─── §4.3.2 partition live load ──────────────────────────────────

/**
 * §4.3.2 — the least partition load, kN/m² of floor: "La carga de dichos elementos deberá ser
 * mayor o igual que 0,75 kN/m²".
 *
 * A LIVE load. The article sits in chapter 4 (Sobrecargas de diseño) and releases the designer
 * with "no se requerirá sobrecarga de repartición": it is the allowance for partitions that may
 * be built or moved anywhere, as ASCE 7 §4.3.2, which it follows. It used to be loaded as a dead
 * row, so it entered 1,2 D (0,90 kN/m² factored) instead of 1,6 L (1,20). The weight of KNOWN
 * partitions stays in the dead load (§3.1.4, `dead-loads.ts`).
 *
 * Not reduced by §4.7: §4.7.1 reduces "las sobrecargas mínimas uniformemente distribuidas Lo,
 * especificadas en la Tabla 4.1", and this one is not a Tabla 4.1 value.
 */
export const PARTITION_LIVE_MINIMUM_KNM2 = 0.75;

/** §4.3.2 — "Cuando el valor de la sobrecarga sea mayor que 3,85 kN/m²", none is owed. */
export const PARTITION_LIVE_EXEMPTION_KNM2 = 3.85;

export const PARTITION_LIVE_REF = clause('cirsoc-101', '2025', '4.3.2',
  'requerimientos para elementos divisorios');

export interface PartitionLiveAllowance {
  /** kN/m² added to the floor live load: the asked value, or 0 when exempt or off. */
  qKNm2: number;
  /** The occupancy's Lo is over 3,85 kN/m². */
  exempt: boolean;
  message: EngineMessage;
  refs: ClauseRef[];
}

/**
 * The §4.3.2 allowance a floor of live load `loKNm2` takes, when `requestedKNm2` is asked for
 * (0: none) and `knownKNm2` of known partitions is already in the dead load (§3.1). The known
 * weight counts toward the 0,75 kN/m² minimum, so the live allowance only has to complete it;
 * one under what is owed is raised to it, and a floor carrying known partitions under the minimum
 * is completed even with the allowance off: §4.3.2 asks at least that much wherever partitions
 * are built.
 */
export function partitionLiveAllowance(loKNm2: number, requestedKNm2: number, knownKNm2 = 0): PartitionLiveAllowance {
  const refs = [PARTITION_LIVE_REF];
  if (loKNm2 > PARTITION_LIVE_EXEMPTION_KNM2) {
    return {
      qKNm2: 0, exempt: true, refs,
      message: msg('loads.cirsoc101.live.partitionExempt', { lo: round(loKNm2, 2), limit: PARTITION_LIVE_EXEMPTION_KNM2 }),
    };
  }
  const known = knownKNm2 > 0 ? knownKNm2 : 0;
  const owed = Math.max(0, PARTITION_LIVE_MINIMUM_KNM2 - known);
  const asked = requestedKNm2 > 0 ? requestedKNm2 : 0;
  const completed = (q: number): PartitionLiveAllowance => ({
    qKNm2: q, exempt: false, refs,
    message: msg('loads.cirsoc101.live.partitionKnownCompleted', { dead: round(known, 3), q: round(q, 3), min: PARTITION_LIVE_MINIMUM_KNM2 }),
  });
  if (asked === 0) {
    if (known === 0) return { qKNm2: 0, exempt: false, refs, message: msg('loads.cirsoc101.live.partitionOff', { min: PARTITION_LIVE_MINIMUM_KNM2 }) };
    if (owed === 0) return { qKNm2: 0, exempt: false, refs, message: msg('loads.cirsoc101.live.partitionKnownCovers', { dead: round(known, 3), min: PARTITION_LIVE_MINIMUM_KNM2 }) };
    return completed(owed);
  }
  if (asked >= owed) return { qKNm2: asked, exempt: false, refs, message: msg('loads.cirsoc101.live.partitionApplied', { q: round(asked, 3) }) };
  if (known > 0) return completed(owed);
  return {
    qKNm2: owed, exempt: false, refs,
    message: msg('loads.cirsoc101.live.partitionBelowMinimum', { q: round(asked, 3), min: PARTITION_LIVE_MINIMUM_KNM2 }),
  };
}

// ─── §4.7 live-load reduction ────────────────────────────────────

/** Table 4.2 — live-load element factor K_LL. */
export type ElementKind =
  | 'interiorColumn' | 'exteriorColumnNoCantilever' | 'edgeColumnWithCantilever'
  | 'cornerColumnWithCantilever' | 'edgeBeamNoCantilever' | 'interiorBeam' | 'other';

const T42 = clause('cirsoc-101', '2025', 'Tabla 4.2', 'factor de sobrecarga K_LL');

export const K_LL: Readonly<Record<ElementKind, number>> = Object.freeze({
  interiorColumn: 4,
  exteriorColumnNoCantilever: 4,
  edgeColumnWithCantilever: 3,
  cornerColumnWithCantilever: 2,
  edgeBeamNoCantilever: 2,
  interiorBeam: 2,
  // "Todos los demás elementos": edge beams with cantilever slabs, cantilever beams,
  // one-way slabs, two-way slabs, and members without continuous shear transfer.
  other: 1,
});

/** §4.7.2 — the reduction does not apply below this threshold. */
export const REDUCTION_THRESHOLD_M2 = 37;

export interface ReductionInputs {
  /** Unreduced Lo from Table 4.1, kN/m². */
  loKNm2: number;
  /** Tributary area A_t, m². */
  tributaryAreaM2: number;
  elementKind: ElementKind;
  /** How many floors the member supports. Drives the 0,5 Lo / 0,4 Lo floor. */
  floorsSupported: number;
  /** True for garages holding passenger vehicles (§4.7.4). */
  passengerGarage?: boolean;
  /** True for places of public assembly (§4.7.5). */
  publicAssembly?: boolean;
  /** True when Table 4.1 marks the occupancy with note (a). */
  noReduction?: boolean;
  /**
   * The member is a one-way slab (§4.7.6). Its live load is not reduced unless it is heavy
   * (§4.7.3). Giving `oneWaySlabSpanM` says the same.
   */
  oneWaySlab?: boolean;
  /** One-way slab span, m (§4.7.6). */
  oneWaySlabSpanM?: number;
  /** Tributary width actually used, m. */
  tributaryWidthM?: number;
}

export interface ReductionResult {
  /** Reduced design live load L, kN/m². */
  lKNm2: number;
  /** L / Lo. 1.0 when no reduction applied. */
  ratio: number;
  /** True when any reduction was applied. */
  reduced: boolean;
  /**
   * Why the result is what it is — shown in the derivation report.
   *
   * Structured: the same explanation appears in the Loads preview, the PDF basis block and
   * a DXF general note, and each of those translates it itself.
   */
  reason: EngineMessage;
  refs: ClauseRef[];
}

/**
 * §4.7.2 Eq. (4.1) — L = Lo (0,25 + 4,57/√(K_LL·A_t)), with the limits of §4.7.3–4.7.6.
 *
 * The order of checks matters and follows the regulation: the article-level
 * prohibitions (§4.7.3 heavy loads, §4.7.5 public assembly) are applied before the
 * general expression, and §4.7.4 replaces it for passenger garages.
 */
export function reduceLiveLoad(inputs: ReductionInputs): ReductionResult {
  const { loKNm2: lo, tributaryAreaM2: at, elementKind, floorsSupported } = inputs;
  const kll = K_LL[elementKind];
  const kllAt = kll * at;
  const eqRef = clause('cirsoc-101', '2025', '4.7.2', 'reducción en sobrecargas uniformes');

  const none = (reason: EngineMessage, refs: ClauseRef[]): ReductionResult =>
    ({ lKNm2: lo, ratio: 1, reduced: false, reason, refs });

  // Table 4.1 note (a) — the row itself forbids the reduction.
  if (inputs.noReduction) {
    return none(msg('loads.cirsoc101.reduction.tableNoteA'),
      [T41, clause('cirsoc-101', '2025', '4.7', 'reducción de sobrecargas')]);
  }

  // §4.7.5 — public assembly loads of 5 kN/m² or less are not reduced; heavier ones go on to §4.7.3.
  if (inputs.publicAssembly && !(lo > 5.0)) {
    return none(msg('loads.cirsoc101.reduction.publicAssembly'),
      [clause('cirsoc-101', '2025', '4.7.5', 'lugares destinados a reuniones públicas')]);
  }

  /*
   * §4.7.6 — "Para losas en una sola dirección, las sobrecargas no se podrán reducir excepto en
   * el caso de sobrecargas pesadas." The normative text of the 2025 edition forbids it outright
   * below 5 kN/m²; only its commentary (C 4.7.6) and ASCE 7 reduce one-way slabs with A_t capped
   * at span × 1,5 span. This applied Eq. (4.1) whenever the width was under that cap. A heavy
   * load goes on to §4.7.3 below.
   */
  if ((inputs.oneWaySlab || inputs.oneWaySlabSpanM !== undefined) && !(lo > 5.0)) {
    return none(msg('loads.cirsoc101.reduction.oneWaySlab'),
      [clause('cirsoc-101', '2025', '4.7.6', 'limitaciones para losas en una sola dirección')]);
  }

  // §4.7.4 — passenger garages are not reduced, except members supporting 2+ floors,
  // which may be reduced by 20 %.
  if (inputs.passengerGarage) {
    const ref = clause('cirsoc-101', '2025', '4.7.4', 'garajes para vehículos de pasajeros');
    if (floorsSupported >= 2) {
      return { lKNm2: 0.8 * lo, ratio: 0.8, reduced: true,
        reason: msg('loads.cirsoc101.reduction.passengerGarageMultiFloor'),
        refs: [ref] };
    }
    return none(msg('loads.cirsoc101.reduction.passengerGarage'), [ref]);
  }

  // §4.7.3 — loads exceeding 5 kN/m² are not reduced, except members supporting 2+
  // floors, which may be reduced by 20 %.
  if (lo > 5.0) {
    const ref = clause('cirsoc-101', '2025', '4.7.3', 'sobrecargas pesadas');
    if (floorsSupported >= 2) {
      return { lKNm2: 0.8 * lo, ratio: 0.8, reduced: true,
        reason: msg('loads.cirsoc101.reduction.heavyMultiFloor', { lo }),
        refs: [ref] };
    }
    return none(msg('loads.cirsoc101.reduction.heavy', { lo }), [ref]);
  }

  // §4.7.2 — the general expression applies only from K_LL·A_t ≥ 37 m².
  if (!(kllAt >= REDUCTION_THRESHOLD_M2)) {
    return none(
      msg('loads.cirsoc101.reduction.belowThreshold', {
        kll, at: round(at, 1), kllAt: round(kllAt, 1), threshold: REDUCTION_THRESHOLD_M2,
      }),
      [eqRef, T42]);
  }

  const raw = lo * (0.25 + 4.57 / Math.sqrt(kllAt));
  const floor = floorsSupported >= 2 ? 0.4 * lo : 0.5 * lo;
  const l = Math.max(raw, Math.min(lo, floor));
  const clamped = raw < floor;

  return {
    lKNm2: Math.min(l, lo),
    ratio: Math.min(l, lo) / lo,
    reduced: Math.min(l, lo) < lo,
    // Two keys rather than one with a conditional tail: a translator must be able to
    // reorder the clamp clause, which a concatenated suffix forbids.
    reason: msg(clamped ? 'loads.cirsoc101.reduction.appliedClamped' : 'loads.cirsoc101.reduction.applied', {
      kll, at: round(at, 1), kllAt: round(kllAt, 1), lo,
      raw: round(raw, 3), floorFactor: floorsSupported >= 2 ? 0.4 : 0.5,
      floorValue: round(floor, 3),
    }),
    refs: [eqRef, T42],
  };
}

