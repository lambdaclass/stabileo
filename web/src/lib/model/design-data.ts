import { fatigueOf } from './fatigue';
import { floorVibrationOf } from './floor-vibration';
import { typicalValue } from '../engine/steel/typical-ends';
import type { WeldLayout } from '../engine/steel/tension-connection';
import { REBAR_BARS } from '../data/reinforcing-steels';
import type { OccupancyBasis } from '../provenance/occupancy-selection';
/**
 * The project's design data: what used to be fixed in the code and is now the project's to
 * state, in one place. The reinforcing steel and its yield strength, the stirrup diameter the
 * depth arithmetic assumes, the clear cover by kind of element, the bar diameters the design may
 * choose from, and the diameter of a wall's bars.
 *
 * Where the reinforcement sheets or the unified plates are built in, the default covers are
 * CIRSOC 201-2025 Table 20.5.1.3.1's under execution control for the default bars, rounded up to
 * 5 mm, and that table gives each kind's minimum; in a build with neither, every default cover is
 * 25 mm and the minimum is the earlier fixed table below. A project that stored its own covers keeps them; one
 * that stored none reads the defaults of the build that opens it.
 */
import { BEAM_BAR_RANGE, COLUMN_BAR_RANGE, SLAB_BAR_RANGE, SLAB_MESH_DIAMETERS, WALL_BAR_RANGE, inRange, slabMeshBars, type SlabFace } from './reinforcement-bars';
import { reinforcementSheets, unifiedPlates } from '../features';
import type { ArchivedSheetAssumptions } from './stored-design-data';
import type { PresumedPile } from './sheet-design-assumptions';
import { migrateSeismicDesign } from './seismic-design';
import { readSheetOptions, readSheetRecord, readSheetAssumptions } from './sheet-option-reader';
import { migrateLateralSystem } from './lateral-system';
import { steelSeismicOf } from './steel-seismic';
import { REBAR_DB } from '../engine/codes/argentina/cirsoc201';
import { specifiedCoverMm } from '../codes/cirsoc201/cover';
import { PROPERTY_SIDES, type PropertyLines } from './foundation/support-axes';
import { placementWithLegacy } from './stored-placement';

export type DesignKind = 'beam' | 'column' | 'slab' | 'wall' | 'footing';
export const DESIGN_KINDS: readonly DesignKind[] = ['beam', 'column', 'slab', 'wall', 'footing'];

/**
 * Exposure as the cover table reads it: not exposed to weather nor in contact with the ground,
 * exposed to weather or in contact with the ground, or cast against and permanently in contact
 * with the ground.
 */
export type Exposure = 'interior' | 'exterior' | 'ground';

export interface LoadBasis extends Pick<OccupancyBasis, 'occupancySelection'> {
  /** ISO time the plan was applied. */
  at: string;
  resultsVersion?: number;
  generatedBy?: string;
  factors: Record<string, import('../codes/regulation').ProvenancedValue<number>>;
  levels: Array<Omit<import('../engine/loads/load-plan').LevelMass, 'nodeIds'>>;
  seismic?: import('../engine/loads/load-plan').LoadPlan['seismic'];
  derivation: import('../codes/message').EngineMessage[];
  assumptions: import('../codes/message').EngineMessage[];
  refs: import('../codes/regulation').ClauseRef[];
}

export interface ProjectDesignData {
  version: 1;
  /** Reinforcing steel: its name and its specified yield strength, MPa. */
  rebarGrade: string;
  rebarFy: number;
  stirrupDiaMm: number;
  /** Clear cover to the outermost bar, m, by kind of element. */
  covers: Record<DesignKind, number>;
  exposure: Record<DesignKind, Exposure>;
  /** `false` when the work is not under execution control: Table 20.5.1.3.1's second column, 5 mm more cover. Absent: under control. */
  executionControl?: false;
  /** Diameters the design may choose from, mm. */
  longDiametersMm: number[];
  stirrupDiametersMm: number[];
  /** The diameters a slab's meshes may choose from, mm, within `SLAB_BAR_RANGE`. */
  slabDiametersMm?: number[];
  /** The closest spacing stirrups, hoops and ties are proposed at, mm: room for the concrete to pass between them. */
  minTieSpacingMm?: number;
  /** The nominal size of the largest aggregate, mm: the 4/3·dagg of the clear spacing between bars (§25.2.1, §25.2.3; dg in EN 1992 8.2(2)). */
  maxAggregateMm?: number;
  /** The diameters a wall's meshes may choose from, mm, within `WALL_BAR_RANGE`. */
  wallDiametersMm?: number[];
  wallBarDiaMm: number;
  /** The allowable bearing pressure footings are presized for where the model states no soil, kPa: a presumption to confirm with the soil study. */
  presumedBearingKPa?: number;
  /** The piles a pile foundation is designed with: their diameter and length, m, and, where the soil profile states no strata, the allowable load of one, kN: a presumption to confirm with the soil study. Absent: the defaults. */
  presumedPile?: PresumedPile;
  /** The sides of the building that are property lines: the footings there are held at the line, and the foundation tools read the same. Absent: none. */
  propertyLines?: PropertyLines;
  /** The elevation every footing of the building is founded at, its underside, m in global Z. Absent: the level the deepest footing asks for. */
  foundingElevation?: number;
  /**
   * Denser ties at both ends of every column, also where no seismic rule asks for them: over
   * lo = max(largest side, clear height/6, 450 mm) at half the spacing. Absent: off.
   */
  columnEndZones?: boolean;
  /** The project's own joist types (its makers' sheets, or geometric definitions). */
  joistTypes?: import('../engine/joists/library').JoistType[];
  /** The sheet set: format, numbering, the documents' language and the revisions per sheet. */
  /**
   * The basis of the loads the last applied plan wrote: its provenanced factors, the weight by
   * level, the seismic derivation, the assumptions and the clauses. Kept so the memoria's actions
   * chapter can justify the loads after the dialog that computed them is closed.
   */
  loadBasis?: LoadBasis;
  /** Ribbed, hollow-core and composite-deck systems, drop panels and capitals, pile steel (`store/special-floors.ts`). */
  specialFloors?: import('./special-floors').SpecialFloorsData;
  /** Parametric stairs and the post-tensioned slabs' tendons (`store/stairs-pt.ts`). */
  stairs?: import('./stairs-pt').StairEntry[];
  postTension?: import('./stairs-pt').PostTensionData;
  /** Fire rating and how each material meets it (`store/fire.ts`). */
  fire?: import('./special-elements').FireSettings;
  /** Corbels, coupling beams, beam openings, masonry walls, infills and connections (`store/special-elements.ts`). */
  specialElements?: import('./special-elements').SpecialElementsData;
  /** The code the steel verification sheets check to, and how their cut list buys (`store/steel-sheets.svelte.ts`). */
  steelSheets?: { code?: import('../steel-sheets/codes').SteelSheetCode; cut?: { waste?: number; stock?: number; round?: number }; criteria?: { target?: number; maxDepth?: number; builtUp?: boolean; gapMm?: number }; unify?: Partial<import('../steel-sheets/unify').UnifyCriteria>; seismic?: import('./steel-seismic').SteelSeismicSystem; vibration?: Record<string, import('./floor-vibration').FloorVibrationSettings>; fatigue?: import('./fatigue').FatigueSettings; /** Its members were checked with the stability analysis of NBR 8800 (4.10), whose result is not saved. */ stability?: true } & import('../engine/steel/typical-ends').SteelTypicals;
  /** The basis code and the wind factor the person confirmed their hand-typed wind for (`store/combination-gaps.svelte.ts`). */
  windByHand?: string;
  /** The foreign codes the project also designs to, by material (`store/foreign-design.ts`). */
  foreignCodes?: import('./foreign-codes').ForeignCodes;
  /** The price bases, the one in use and the summary shares of the budget (`store/budget.ts`). */
  budget?: { bases: import('../engine/budget/budget').PriceBase[]; activeBaseId?: string; shares?: import('../engine/budget/budget').SummaryShares };
  /** Models of other disciplines linked to the project, and the versions published (`store/federation.svelte.ts`). */
  federation?: { links: import('../engine/federation/linked').LinkedModel[]; versions: import('../engine/federation/versions').PublishedVersion[] };
  /** Constructions, walls and partitions, rooms (`store/architecture.ts`). */
  /** Construction phases and what each builds (`store/site.svelte.ts`). */
  site?: import('../engine/site/phases').SiteData;
  architecture?: { constructions: import('../engine/architecture/architecture').Construction[]; walls: import('../engine/architecture/architecture').ArchWall[]; rooms: import('../engine/architecture/architecture').Room[] };
  /** Service condition and temperature of the timber members (CIRSOC 601 CM and Ct). */
  timber?: import('../engine/design/materials/timber').TimberSettings;
  /** The load cases that act on unshored composite beams before their concrete hardens. */
  composite?: { beforeHardening: number[] };
  /**
   * How the project goes to other programs. `ifcColumnTop`: where a column's body ends in the IFC
   * against the slab it meets: the slab's top (the whole joint in the column, the default), the
   * slab's soffit, or the node's axis; what is above goes to the slab, or to the deepest beam where
   * there is no slab.
   */
  exchange?: { ifcColumnTop?: 'slabTop' | 'slabSoffit' | 'axis' };
  /** How far apart, mm, two members' lengths may be and their frames still repeat (`repeatedFrames`). Absent: 0, the same to the millimetre. */
  frameToleranceMm?: number;
  /** Cover a person set for one member, m, by element id: it replaces its kind's (`covers`). */
  coverByElement?: Record<string, number>;
  /** The material the Building mode draws each kind of element in, by material id. Absent: the model's first that fits. */
  buildingMaterials?: Partial<Record<BuildingMaterialKind, number>>;
  /** The listings' columns and filters, and the waste added to the quantities (`store/listings.ts`). */
  listings?: { configs?: Record<string, { columns?: string[]; text?: string; failingOnly?: boolean }>; wastePct?: number };
  sheets?: {
    format: import('../sheets/formats').SheetFormat; prefix: string; start: number; language?: string; kinds?: string[]; revisions?: Record<string, { code: string; date?: string; note?: string }>;
    /** The set as an ordered list of entries (`sheets/sheet-entries.ts`); absent, one per kind. */
    entries?: import('../sheets/sheet-entries').SheetEntry[];
    display?: import('../sheets/display').SheetDisplay;
    titleBlock?: import('../sheets/sheet-entries').TitleBlockTemplate;
    /** The person's adjustments to the composed sheets, by drawing key (`sheets/sheet-layout.ts`). */
    layout?: import('../sheets/sheet-layout').SheetLayout;
    /** The construction details chosen from the catalogue and the plan kind each goes on; absent, the defaults (`sheets/details/catalog.ts`). */
    details?: Array<{ id: string; target: string }>;
  };
  /** How a seismic project designs its concrete (`seismic-design.ts`). Absent: the defaults. */
  seismic?: import('./seismic-design').SeismicDesignSettings;
  /**
   * Which members are part of the lateral-force-resisting system (`lateral-system.ts`): by
   * physical element, by member, and the default for the beams. Absent: nothing declared.
   */
  lateralSystem?: import('./lateral-system').LateralSystemData;
  /** The bars adopted in the reinforcement sheets, their code and schedule (`rc-sheets/`). */
  rcSheets?: import('../rc-sheets/types').StoredRcSheets;
  /** How the beams take torsion and the choices the design makes before it starts (`rc-sheets/design-options.ts`). Absent: none stated. */
  designOptions?: import('../rc-sheets/design-options').DesignOptions;
  /** Where the members stand on their lines: the beams' and slabs' level reference and each column stack's fixed point (`placement.ts`). */
  placement?: import('./placement').Placement;
  /** A predetermined slab base mat, deducted before bands are added (absent: the minimum). */
  slabBase?: Partial<Record<SlabFace, { diameter: number; spacing: number }>>;
}

/**
 * The design data as the project stores it: only what someone stated. What it leaves out is read
 * from the defaults in force (`migrateDesignData`), so a default that later changes is not frozen.
 */
export type StoredDesignData = { version: 1 } & ArchivedSheetAssumptions & Partial<Omit<ProjectDesignData, keyof ArchivedSheetAssumptions | 'version' | 'covers' | 'exposure' | 'designOptions'>>
  & { designOptions?: Record<string, unknown>; covers?: Partial<Record<DesignKind, number>>; exposure?: Partial<Record<DesignKind, Exposure>> };

export { migrateStoredDesignData } from './stored-design-data';

const propertyLinesOf = (v: unknown): PropertyLines | undefined => {
  if (!v || typeof v !== 'object') return undefined;
  const on = PROPERTY_SIDES.filter((k) => (v as Record<string, unknown>)[k] === true);
  return on.length ? Object.fromEntries(on.map((k) => [k, true])) : undefined;
};

export { FOUNDING_RANGE, MIN_TIE_SPACING_RANGE, MORE_PILES_MAX, PRESUMED_BEARING_RANGE, PRESUMED_PILE_RANGE, pileLayerStrata, presumedPileOf } from './sheet-design-assumptions';
export type { PileLayer, PresumedPile } from './sheet-design-assumptions';

/** Every diameter the bar table knows, mm. */
export const BAR_DIAMETERS_MM: readonly number[] = REBAR_DB.map((r) => r.diameter);

/** The bar of a list a design starts from: `usual` where the list has it, else the nearest above, else the largest. */
export const preferredBar = (list: readonly number[], usual: number): number =>
  list.includes(usual) ? usual : [...list].sort((p, q) => p - q).find((x) => x > usual) ?? Math.max(...list);

export const tableCovers = (): boolean => unifiedPlates() || reinforcementSheets();

export function usesMeshBarLists(): boolean {
  return unifiedPlates() || readSheetOptions !== undefined;
}

function knownBarList(list: unknown, fallback: number[], range?: { min: number; max: number }): number[] {
  if (!Array.isArray(list)) return fallback;
  const valid = list.filter((value): value is number => BAR_DIAMETERS_MM.includes(value) && (!range || inRange(value, range)));
  return valid.length ? [...new Set(valid)].sort((a, b) => a - b) : fallback;
}

function meshBarLists(source: Record<string, unknown> = {}) {
  if (!usesMeshBarLists()) return undefined;
  return {
    slab: knownBarList(source.slabDiametersMm, [...SLAB_MESH_DIAMETERS], SLAB_BAR_RANGE),
    wall: knownBarList(source.wallDiametersMm, BAR_DIAMETERS_MM.filter(d => inRange(d, WALL_BAR_RANGE) && d <= 16), WALL_BAR_RANGE),
  };
}

export const LEGACY_DEFAULT_COVERS: Readonly<Record<DesignKind, number>> = { beam: 0.025, column: 0.025, slab: 0.025, wall: 0.025, footing: 0.025 };
export const TABLE_DEFAULT_COVERS: Readonly<Record<DesignKind, number>> = { beam: 0.03, column: 0.03, slab: 0.025, wall: 0.025, footing: 0.055 };

export function defaultDesignData(): ProjectDesignData {
  const assumptions = readSheetAssumptions?.();
  const meshBars = meshBarLists();
  const stirrups = BAR_DIAMETERS_MM.filter(d => d <= 12);
  return {
    version: 1,
    rebarGrade: 'ADN 420', rebarFy: 420,
    stirrupDiaMm: preferredBar(stirrups, 8),
    covers: { ...(tableCovers() ? TABLE_DEFAULT_COVERS : LEGACY_DEFAULT_COVERS) },
    exposure: { beam: 'interior', column: 'interior', slab: 'interior', wall: 'interior', footing: 'ground' },
    longDiametersMm: BAR_DIAMETERS_MM.filter((d) => d >= 10),
    stirrupDiametersMm: stirrups,
    ...(meshBars && { slabDiametersMm: meshBars.slab }),
    ...assumptions?.detailing,
    ...(meshBars && { wallDiametersMm: meshBars.wall }),
    wallBarDiaMm: 12,
    ...assumptions?.foundation,
  };
}

/**
 * The minimum clear cover to the outermost steel, m, of CIRSOC 201-2025 Table 20.5.1.3.1 for
 * cast-in-place concrete that is not prestressed: by kind of element, exposure, the largest bar
 * and, for beams and columns, the stirrup it is measured to; under execution control unless said.
 */
export function minimumCover(kind: DesignKind, exposure: Exposure, largestBarMm: number, o: { stirrupMm?: number; control?: boolean } = {}): number {
  if (!tableCovers()) {
    if (exposure === 'ground' || kind === 'footing') return 0.075;
    if (exposure === 'exterior') return largestBarMm >= 19 ? 0.05 : 0.04;
    if (kind === 'slab' || kind === 'wall') return largestBarMm >= 43 ? 0.04 : 0.02;
    return 0.04;
  }
  return specifiedCoverMm({ element: kind, exposure, dbMm: largestBarMm, ...o }) / 1000;
}

/** A kind's minimum cover under these data: their stirrup, largest bar and execution control. */
export const minimumCoverFor = (d: ProjectDesignData, kind: DesignKind): number =>
  minimumCover(kind, d.exposure[kind], largestBar(d, kind), { stirrupMm: d.stirrupDiaMm, control: d.executionControl !== false });

export const tableCoverFor = (d: ProjectDesignData, kind: DesignKind): number =>
  specifiedCoverMm({ element: kind, exposure: d.exposure[kind], dbMm: sheetLargestBar(d, kind), stirrupMm: d.stirrupDiaMm, control: d.executionControl !== false }) / 1000;

type CoverMinimum = (d: ProjectDesignData, kind: DesignKind) => number;

/** The largest bar a kind of element takes under these data, mm: from the bars its rows choose among, not another family's. */
export function largestBar(d: ProjectDesignData, kind: DesignKind): number {
  if (unifiedPlates() || kind === 'slab') return sheetLargestBar(d, kind);
  return kind === 'wall' ? d.wallBarDiaMm : Math.max(0, ...d.longDiametersMm);
}

export function sheetLargestBar(d: ProjectDesignData, kind: DesignKind): number {
  if (kind === 'wall') return Math.max(...(d.wallDiametersMm ?? [d.wallBarDiaMm]));
  if (kind === 'slab') return Math.max(0, ...slabMeshBars(d));
  const range = kind === 'beam' ? BEAM_BAR_RANGE : kind === 'column' ? COLUMN_BAR_RANGE : null;
  const own = range ? d.longDiametersMm.filter((x) => inRange(x, range)) : d.longDiametersMm;
  return Math.max(0, ...(own.length ? own : d.longDiametersMm));
}

/** The kinds whose stated cover is under the table's minimum for their exposure. */
export function coversUnderMinimum(d: ProjectDesignData, minimumOf: CoverMinimum = minimumCoverFor): Array<{ kind: DesignKind; cover: number; minimum: number }> {
  return DESIGN_KINDS.map((kind) => ({ kind, cover: d.covers[kind], minimum: minimumOf(d, kind) }))
    .filter((x) => x.cover < x.minimum - 1e-9);
}

/** Every cover set to the table's minimum for its exposure, rounded up to 5 mm: the CIRSOC preset. */
export function withCirsocCovers(d: ProjectDesignData, minimumOf: CoverMinimum = minimumCoverFor): ProjectDesignData {
  const covers = { ...d.covers };
  for (const k of DESIGN_KINDS) covers[k] = Math.ceil(minimumOf(d, k) * 200 - 1e-9) / 200;
  return { ...d, covers };
}

/** Read any stored shape, including none; what it does not state is the default. */
export function migrateDesignData(raw: unknown): ProjectDesignData {
  const def = defaultDesignData();
  if (!raw || typeof raw !== 'object') return def;
  const e = raw as Record<string, unknown>;
  const pos = (v: unknown, fb: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fb);
  const byKind = <T>(v: unknown, fb: Record<DesignKind, T>, ok: (x: unknown) => x is T): Record<DesignKind, T> => {
    const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
    return Object.fromEntries(DESIGN_KINDS.map((k) => [k, ok(o[k]) ? o[k] : fb[k]])) as Record<DesignKind, T>;
  };
  const assumptions = readSheetAssumptions?.(e);
  const legacyStirrup = unifiedPlates() && !Array.isArray(e.stirrupDiametersMm) && typeof e.stirrupDiaMm === 'number' && BAR_DIAMETERS_MM.includes(e.stirrupDiaMm);
  const stirrups = knownBarList(legacyStirrup ? [...def.stirrupDiametersMm, e.stirrupDiaMm] : e.stirrupDiametersMm, def.stirrupDiametersMm);
  const meshBars = meshBarLists(e);
  if (unifiedPlates() && meshBars && !Array.isArray(e.wallDiametersMm) && typeof e.wallBarDiaMm === 'number' && BAR_DIAMETERS_MM.includes(e.wallBarDiaMm) && inRange(e.wallBarDiaMm, WALL_BAR_RANGE)) {
    meshBars.wall = knownBarList([...meshBars.wall, e.wallBarDiaMm], meshBars.wall);
  }
  const selectedBar = (stored: unknown, allowed: number[] | undefined, fallback: number) => {
    if (unifiedPlates() && allowed) return typeof stored === 'number' && allowed.includes(stored) ? stored : preferredBar(allowed, fallback);
    return typeof stored === 'number' && BAR_DIAMETERS_MM.includes(stored) ? stored : fallback;
  };
  return {
    version: 1,
    rebarGrade: typeof e.rebarGrade === 'string' && e.rebarGrade ? e.rebarGrade : def.rebarGrade,
    rebarFy: pos(e.rebarFy, def.rebarFy),
    stirrupDiaMm: selectedBar(e.stirrupDiaMm, stirrups, def.stirrupDiaMm),
    covers: byKind(e.covers, def.covers, (x): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0),
    exposure: byKind(e.exposure, def.exposure, (x): x is Exposure => x === 'interior' || x === 'exterior' || x === 'ground'),
    longDiametersMm: knownBarList(e.longDiametersMm, def.longDiametersMm),
    stirrupDiametersMm: stirrups,
    ...(meshBars && { slabDiametersMm: meshBars.slab }),
    ...assumptions?.detailing,
    ...(meshBars && { wallDiametersMm: meshBars.wall }),
    wallBarDiaMm: selectedBar(e.wallBarDiaMm, meshBars?.wall, def.wallBarDiaMm),
    ...assumptions?.foundation,
    ...((l) => (l ? { propertyLines: l } : {}))(propertyLinesOf(e.propertyLines)),
    ...assumptions?.elevation,
    ...(e.columnEndZones === true ? { columnEndZones: true } : {}),
    ...((o) => (o ? { designOptions: o } : {}))(readSheetOptions?.(e.designOptions, e.rcSheets)),
    ...(e.executionControl === false ? { executionControl: false as const } : {}),
    ...(Array.isArray(e.joistTypes) ? { joistTypes: (e.joistTypes as Array<{ id?: unknown; name?: unknown }>).filter((t) => typeof t?.id === 'string' && typeof t?.name === 'string') as never } : {}),
    ...(e.slabBase && typeof e.slabBase === 'object' ? { slabBase: e.slabBase as ProjectDesignData['slabBase'] } : {}),
    ...placementWithLegacy(e.placement, (e.rcSheets as { fixedPoints?: unknown } | undefined)?.fixedPoints),
    ...readSheetRecord?.(e.rcSheets),
    // The seismic roles fixed by hand are the lateral-system declaration under its older name:
    // they move there (`migrateLateralSystem`), and the seismic settings keep none of their own.
    ...(e.seismic && typeof e.seismic === 'object' ? { seismic: { ...migrateSeismicDesign(e.seismic), roles: {} } } : {}),
    ...((lateral) => (lateral ? { lateralSystem: lateral } : {}))(migrateLateralSystem(e.lateralSystem, (e.seismic as { roles?: Record<string, unknown> } | undefined)?.roles)),
    ...(e.sheets && typeof e.sheets === 'object' ? { sheets: e.sheets as ProjectDesignData['sheets'] } : {}),
    ...(e.loadBasis && typeof e.loadBasis === 'object' ? { loadBasis: e.loadBasis as LoadBasis } : {}),
    ...(e.timber && typeof e.timber === 'object' ? { timber: e.timber as ProjectDesignData['timber'] } : {}),
    ...((ids) => (Array.isArray(ids) ? { composite: { beforeHardening: ids.filter((id): id is number => typeof id === 'number') } } : {}))((e.composite as { beforeHardening?: unknown } | undefined)?.beforeHardening),
    ...(e.specialFloors && typeof e.specialFloors === 'object' ? { specialFloors: e.specialFloors as ProjectDesignData['specialFloors'] } : {}),
    ...(Array.isArray(e.stairs) ? { stairs: (e.stairs as Array<{ id?: unknown }>).filter((x) => typeof x?.id === 'string') as ProjectDesignData['stairs'] } : {}),
    ...(e.postTension && typeof e.postTension === 'object' ? { postTension: e.postTension as ProjectDesignData['postTension'] } : {}),
    ...(e.fire && typeof e.fire === 'object' ? { fire: e.fire as ProjectDesignData['fire'] } : {}),
    ...(e.specialElements && typeof e.specialElements === 'object' ? { specialElements: e.specialElements as ProjectDesignData['specialElements'] } : {}),
    ...(e.foreignCodes && typeof e.foreignCodes === 'object' ? { foreignCodes: e.foreignCodes as ProjectDesignData['foreignCodes'] } : {}),
    ...steelSheetsOf(e.steelSheets),
    ...(e.site && typeof e.site === 'object' && Array.isArray((e.site as { phases?: unknown }).phases) ? { site: e.site as ProjectDesignData['site'] } : {}),
    ...(e.architecture && typeof e.architecture === 'object' && Array.isArray((e.architecture as { walls?: unknown }).walls) ? { architecture: e.architecture as ProjectDesignData['architecture'] } : {}),
    ...(e.federation && typeof e.federation === 'object' && Array.isArray((e.federation as { links?: unknown }).links) ? { federation: e.federation as ProjectDesignData['federation'] } : {}),
    ...(e.budget && typeof e.budget === 'object' && Array.isArray((e.budget as { bases?: unknown }).bases) ? { budget: e.budget as ProjectDesignData['budget'] } : {}),
    ...((x) => (x && typeof x === 'object' && ['slabTop', 'slabSoffit', 'axis'].includes(String((x as { ifcColumnTop?: unknown }).ifcColumnTop))
      ? { exchange: { ifcColumnTop: (x as { ifcColumnTop: 'slabTop' | 'slabSoffit' | 'axis' }).ifcColumnTop } } : {}))(e.exchange),
    ...(e.listings && typeof e.listings === 'object' && !Array.isArray(e.listings) ? { listings: e.listings as ProjectDesignData['listings'] } : {}),
    ...(typeof e.windByHand === 'string' ? { windByHand: e.windByHand } : {}),
    ...(typeof e.frameToleranceMm === 'number' && Number.isFinite(e.frameToleranceMm) && e.frameToleranceMm > 0 ? { frameToleranceMm: Math.min(e.frameToleranceMm, 500) } : {}),
    ...((c) => (Object.keys(c).length ? { coverByElement: c } : {}))(
      e.coverByElement && typeof e.coverByElement === 'object' && !Array.isArray(e.coverByElement)
        ? Object.fromEntries(Object.entries(e.coverByElement as Record<string, unknown>).filter((x): x is [string, number] => typeof x[1] === 'number' && Number.isFinite(x[1]) && x[1] >= 0 && x[1] < 0.2))
        : {}),
    ...((m) => (Object.keys(m).length ? { buildingMaterials: m } : {}))(
      e.buildingMaterials && typeof e.buildingMaterials === 'object' && !Array.isArray(e.buildingMaterials)
        ? Object.fromEntries(Object.entries(e.buildingMaterials as Record<string, unknown>).filter((x): x is [string, number] => (BUILDING_MATERIAL_KINDS as readonly string[]).includes(x[0]) && Number.isInteger(x[1])))
        : {}),
  };
}

/** What the Building mode states a material for: the concrete of each kind of element, and the structural steel and timber. */
export const BUILDING_MATERIAL_KINDS = ['column', 'wall', 'beam', 'slab', 'foundation', 'steel', 'timber'] as const;
export type BuildingMaterialKind = (typeof BUILDING_MATERIAL_KINDS)[number];

export const REBAR_GRADES: ReadonlyArray<{ name: string; fy: number }> = REBAR_BARS.map(({ name, fy }) => ({ name, fy }));

/** f'c of a concrete material: its own `fc` when stated, else the `fy` older projects kept it in. */
export function concreteFc(m: { fc?: number; fy?: number } | undefined): number | undefined {
  return m?.fc ?? m?.fy;
}

function steelSheetsOf(raw: unknown): Pick<ProjectDesignData, 'steelSheets'> {
  const r = (raw ?? {}) as { code?: unknown; cut?: { waste?: unknown; stock?: unknown; round?: unknown }; criteria?: { target?: unknown; maxDepth?: unknown; builtUp?: unknown; gapMm?: unknown }; unify?: Record<string, unknown>; connections?: Record<string, unknown>; angles?: Record<string, unknown> };
  const code = typeof r.code === 'string' && ['cirsoc301-2018', 'aisc360-22', 'en1993-1-1', 'nsr10-f2', 'is800-2007', 'nbr8800-2024', 'nbr8800-2008', 'e090-2006', 'nch427-2016', 'ntc-acero-2023', 'bnbc2020-steel', 'nec15-steel', 'cythye-2018', 'sni1729-2020', 'ce2021-steel', 'ntc2018-steel'].includes(r.code) ? r.code as NonNullable<ProjectDesignData['steelSheets']>['code'] : undefined;
  const waste = typeof r.cut?.waste === 'number' && r.cut.waste >= 0 && r.cut.waste <= 0.5 ? r.cut.waste : undefined;
  const stock = typeof r.cut?.stock === 'number' && r.cut.stock > 0 && r.cut.stock <= 24 ? r.cut.stock : undefined;
  const round = typeof r.cut?.round === 'number' && r.cut.round >= 0 && r.cut.round <= 5000 ? r.cut.round : undefined;
  const cut = { ...(waste !== undefined ? { waste } : {}), ...(stock !== undefined ? { stock } : {}), ...(round !== undefined ? { round } : {}) };
  const target = typeof r.criteria?.target === 'number' && r.criteria.target >= 0.5 && r.criteria.target <= 1 ? r.criteria.target : undefined;
  const maxDepth = typeof r.criteria?.maxDepth === 'number' && r.criteria.maxDepth > 0 ? r.criteria.maxDepth : undefined;
  const gapMm = typeof r.criteria?.gapMm === 'number' && r.criteria.gapMm >= 0 && r.criteria.gapMm <= 50 ? r.criteria.gapMm : undefined;
  const criteria = { ...(target !== undefined ? { target } : {}), ...(maxDepth !== undefined ? { maxDepth } : {}), ...(typeof r.criteria?.builtUp === 'boolean' ? { builtUp: r.criteria.builtUp } : {}), ...(gapMm !== undefined ? { gapMm } : {}) };
  const u = r.unify ?? {};
  const unify = {
    ...(typeof u.maxPerSet === 'number' && Number.isInteger(u.maxPerSet) && u.maxPerSet >= 1 && u.maxPerSet <= 6 ? { maxPerSet: u.maxPerSet } : {}),
    ...(typeof u.extra === 'number' && u.extra >= 0 && u.extra <= 1 ? { extra: u.extra } : {}),
    ...(['byLevel', 'chordsTogether', 'webTogether'] as const).reduce((o, k) => (typeof u[k] === 'boolean' ? { ...o, [k]: u[k] } : o), {}),
  };
  const connections = typicalConnectionsOf(r.connections);
  const angles = typicalAnglesOf(r.angles);
  const seismic = steelSeismicOf((r as { seismic?: unknown }).seismic);
  const vibration = floorVibrationOf((r as { vibration?: unknown }).vibration), fatigue = fatigueOf((r as { fatigue?: unknown }).fatigue);
  const out = {
    ...(vibration ? { vibration } : {}), ...(fatigue ? { fatigue } : {}),
    ...(code ? { code } : {}), ...(Object.keys(cut).length ? { cut } : {}), ...(Object.keys(criteria).length ? { criteria } : {}), ...(Object.keys(unify).length ? { unify } : {}),
    ...(connections ? { connections } : {}), ...(angles ? { angles } : {}), ...(seismic ? { seismic } : {}),
    ...((r as { stability?: unknown }).stability === true ? { stability: true as const } : {}),
  };
  return Object.keys(out).length ? { steelSheets: out } : {};
}

const posInt = (v: unknown, max: number) => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= max ? v : undefined);

function typicalConnectionsOf(raw: unknown): import('../engine/steel/typical-ends').TypicalConnections | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: import('../engine/steel/typical-ends').TypicalConnections = {};
  for (const role of ['column', 'beam', 'brace'] as const) {
    const c = (raw as Record<string, unknown>)[role] as Record<string, unknown> | undefined;
    if (!c || typeof c !== 'object') continue;
    const connected = c.connected === 'all' ? 'all' : 'auto';
    if (c.kind === 'welded' && ['longitudinal', 'transverse', 'longitudinalAndTransverse'].includes(String(c.weld))) {
      const lengthMm = typicalValue('lengthMm', c.lengthMm);
      out[role] = { kind: 'welded', connected, weld: c.weld as WeldLayout, ...(lengthMm ? { lengthMm } : {}) };
    } else if (c.kind === 'bolted' && (c.holeKind === 'standard' || c.holeKind === 'oversize')) {
      const d = typicalValue('diameterMm', c.diameterMm), n = typicalValue('boltsPerLine', c.boltsPerLine), lines = typicalValue('lines', c.lines), pitch = typicalValue('pitchMm', c.pitchMm);
      out[role] = { kind: 'bolted', connected, holeKind: c.holeKind as 'standard' | 'oversize', ...(d ? { diameterMm: d } : {}), ...(n ? { boltsPerLine: n } : {}), ...(lines ? { lines } : {}), ...(pitch ? { pitchMm: pitch } : {}) };
    }
  }
  return Object.keys(out).length ? out : undefined;
}

function typicalAnglesOf(raw: unknown): import('../engine/steel/typical-ends').TypicalAngles | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const a = raw as Record<string, unknown>;
  const endCondition = ['concentric', 'e5aLong', 'e5aShort', 'e5bLong', 'e5bShort'].includes(String(a.endCondition)) ? String(a.endCondition) : undefined;
  const connectors = posInt(a.connectors, 20);
  const connector = a.connector === 'welded' || a.connector === 'snugBolts' ? (a.connector as 'welded' | 'snugBolts') : undefined;
  const out = { ...(endCondition ? { endCondition } : {}), ...(connectors ? { connectors } : {}), ...(connector ? { connector } : {}) };
  return Object.keys(out).length ? out : undefined;
}

/** A member's cover, m: the largest of its elements' covers, each the one a person set for it, else its kind's. */
export function memberCover(dd: Pick<ProjectDesignData, 'covers' | 'coverByElement'>, kind: DesignKind, elements: readonly number[]): number {
  return elements.length ? Math.max(...elements.map((id) => dd.coverByElement?.[String(id)] ?? dd.covers[kind])) : dd.covers[kind];
}
