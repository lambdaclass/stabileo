import { beamRectangle, isRectangle, isRound } from '../rc-sheets/section-shape';
import { ec2SetOf } from '../rc-sheets/ec2/basis';
import { jurisdictionOfOption } from '../codes/jurisdictions';
import { GRAVITY_TYPES, gravityEndShears, seismicGravityFactors } from '../engine/design/seismic/gravity-shear';
import { slabMeshBars } from '../model/reinforcement-bars';
import { sheetAssumptionDefaults } from '../model/sheet-design-assumptions';
import { sheetStairs } from './rc-sheets-stairs';
import type { StairRow } from '../rc-sheets/stair-row';
import { tp } from '../i18n';
import { uiStore } from './ui.svelte';
import { modelStore } from './model.svelte';
import { loadFamilyOfRegulations, type LoadFamilyChoice } from '../codes/families/stacks';
import { regulationsStore } from './regulations.svelte';
import { rulesFor } from '../rc-sheets/codes';
import { resultsStore } from './results.svelte';
import { physicalGroups, physicalThickness } from './physical';
import { flangeless, routeOf } from '../rc-sheets/typology-routes';
import { lintelBeamDemand } from '../rc-sheets/lintel-demand';
import { LINTEL_MESH_CHECK } from '../rc-sheets/wall-mesh-notice';
import { check as checkLine } from '../rc-sheets/types';
import { couplingLines, openingBars } from '../rc-sheets/wall-openings-row';
import { withPunchingOpenings } from '../rc-sheets/punching-openings';
import { ribDemands, type RibSystemInput } from '../rc-sheets/rib-demands';
import { ribRow, withHeld, withRibs, type RibAdopted, type RibRow } from '../rc-sheets/rib-row';
import { RIB_GROUP_KIND, ribSystem } from '../model/building/slab-ribs';
import { spanAngleOf } from '../model/building/slab-span';
import { slabOpeningBars } from '../rc-sheets/slab-openings';
import { slabOutlines } from '../model/building/slab-outlines';
import { memberElevations, storeyElevations, storeyNamer } from './storey-levels';
import { midStoreys, type MidStorey } from '../rc-sheets/storeys';
import { BRIDGE_GROUP_KIND } from '../bridge/apply';
import { physicalModelReadable } from './plates-from-shells';
import { attachService } from './rc-sheets-service';
import { materialFamilyOf, CONCRETE_E_BAND_MPA } from '../model/material-family';
import { catalogueGradeFamily } from '../engine/steel/grade-family';
import { applyPlateMeshes, physicalPlates, planPlateMesh, plateEntry, plateShellKeys, plateStatus, type PlateMeshPlan } from './physical-plates';
import { designData, patchOwnDesignData, setDesignData, storedDesignData } from './design-data';
import { sheetsStateFingerprint } from './rc-sheets-state';
import { activeCombinations, activePerCombo3D, activeResultSet3D } from './active-results';
import { DEFAULT_E060_SYSTEM, E060_GRAVITY, E060_JOINT, E060_JOINT_CLAUSES, frameOf } from '../rc-sheets/e060-seismic/rules';
import { plasticHeight } from '../rc-sheets/e060-seismic/wall';
import { softFactor, storeyOf } from '../engine/design/seismic/soft-storey';
import { hasSeismicLoads, seismicCaseIds, seismicSettings } from './seismic-design.svelte';
import type { SeismicDesignSettings } from '../model/seismic-design';
import { DESIGN_OPTION_FLAGS, readDeflectionSettings, type AlternativeOptions, type DeflectionSettings, type DesignOptionFlag, type DesignOptions } from '../rc-sheets/design-options';
import { defaultLevelName, sortedLevels } from '../model/grid';
import { computeJointPsiFromModel } from '../engine/codes/argentina/cirsoc201';
import { computeBeamCriticalSections } from '../engine/station-design-forces';
import { beamFlangeSides, beamSlabsBeside } from '../engine/design/beam-flange';
import { jointChecks } from '../rc-sheets/joints';
import { strongColumns } from '../rc-sheets/strong-columns';
import { DEFAULT_103 } from '../codes/inpres103/basis';
import { capacityColumns103 } from '../rc-sheets/inpres103/frame';
import { capacityFeet103, columnBase103, wallBase103 } from '../rc-sheets/inpres103/foundation';
import { jointChecks103 } from '../rc-sheets/inpres103/joint';
import { readFrame103 } from '../rc-sheets/inpres103/read-frame';
import { slabSteel103 } from '../rc-sheets/inpres103/slab-steel';
import { placed103, wallPlaces103, wallShares103 } from '../rc-sheets/inpres103/walls';
import type { ColumnActions103, FrameCases103 } from '../rc-sheets/inpres103/types';
import { withLapFit } from '../rc-sheets/column-ties';
import { concreteFc, memberCover, type DesignKind, type ProjectDesignData } from '../model/design-data';
import { developsAtFace, lateralReadingOf, spanLateralReading } from '../model/lateral-system';
import { beamDemands, columnDemands, levelGeometry, punchingDemands, slabDemands, wallDemands, type DemandGroup, type DemandInput, type DemandSet } from '../rc-sheets/demands';
import { atFloorHeight, floorHeight, slabPlan, type LevelGeometry, type LevelPlan } from '../rc-sheets/slab-plan';
import type { PunchingRow } from '../rc-sheets/punching-row';
import { FOUNDATION_SYSTEMS, type FootingDemand, type FootingRow, type FoundationSystem } from '../rc-sheets/footing-types';
import { layoutSummary, type FoundationLayout } from '../rc-sheets/footing-layouts';
import { footingPreview } from './rc-sheets-footing-preview.svelte';
import { currentFootingDemands, designFootingStraps, footingContext, footingSizing, foundationRowsSteps, foundationSystem, isFootingKey, solutionsOf, strapKeyOf, withAdoptedCombined } from './rc-sheets-footings';
import { withOverlaps } from '../rc-sheets/footing-overlaps';
import { withStrapBeams } from '../rc-sheets/footing-strap';
import { sheetStoreys, swayParts } from './rc-sheets-sway';
import { setBeamAggregate } from '../rc-sheets/bars';
import { aggregateShareOf } from '../rc-sheets/aci318-08/basis';
import { TOP_CLEAR } from '../rc-sheets/tcvn5574/beam-actions';
import { setRowClearFactor } from '../rc-sheets/column-layout';
import { CRITERIA, criteriaKey, criteriaOf, readCriteria, type CriterionId } from '../rc-sheets/criteria';
import type { BeamDemand, BeamRow } from '../rc-sheets/beam-row';
import { cirsocShrinkFailsDeflection } from '../rc-sheets/deflection';
import { lineRowStatus, type LineAdopted, type LineLayout } from '../rc-sheets/beam-line';
import type { ColumnRow, StackPlace } from '../rc-sheets/column-row';
import { stackOver } from '../rc-sheets/column-stack';
import { wallHeights, wallPlaces, wallStacks } from '../rc-sheets/wall-stack';
import { withWallJoint } from '../rc-sheets/wall-joint';
import { SLAB_FACES, type SlabRow } from '../rc-sheets/slab-row';
import type { LintelDemand, WallRow } from '../rc-sheets/wall-row';
import type { CoupledPlace103 } from '../rc-sheets/inpres103/types';
import { withWallLaps103 } from '../rc-sheets/inpres103/laps';
import { settleCoupled103 } from '../rc-sheets/inpres103/coupled';
import { lintelOverstrength103, lintelRow103, type LintelRow } from '../rc-sheets/inpres103/coupling';
import { makeFmt, type Fmt } from '../rc-sheets/format';
import { sheetStrength } from '../rc-sheets/concrete-classes';
import { defaultRcSheetsData, RC_SHEETS_LOGIC, SHEET_CODES, SHEET_FAMILIES, sheetCodeOfOption, withMissingForces, type SheetCode, type Adopted, type BeamAdopted, type ColumnAdopted, type RcSheetsData, type RowStatus, type StoredRcSheets, type SheetFamily, type SlabAdopted, type TorsionMode, type WallAdopted } from '../rc-sheets/types';
import { withSpanLineCheck } from '../rc-sheets/span-line-adoption';
import type { AnalysisResults3D } from '../engine/types-3d';
import { sheetsLeftOut, type LeftOut } from '../rc-sheets/coverage';
import { designPierAt, foundationPiers, memberAxes, storeyPiers, withApart, withPierColumns, withPierFeet, withWallFeet, type PierHooks } from './rc-sheets-piers';
import { legOfPier, type PierDesign } from '../rc-sheets/pier-row';

export type SheetRow = BeamRow | ColumnRow | SlabRow | WallRow | PunchingRow | FootingRow | StairRow;

export interface SheetRows {
  beam: BeamRow[];
  /** Each physical beam as one continuous run of bars over its spans. */
  line: LineLayout[];
  column: ColumnRow[];
  slab: SlabRow[];
  /** Each level's slab bars laid out across its panels. */
  slabPlan: LevelPlan[];
  wall: WallRow[];
  punching: PunchingRow[];
  /** The adopted foundation layout's footings; none until one is adopted. */
  footing: FootingRow[];
  /** The stairs the project has: the desk's and the flights of the model. */
  stair: StairRow[];
  /** Every layout the building's foundation may take, to compare and adopt, the recommendation (`auto`) among them. */
  footingLayouts?: FoundationLayout[];
  /** The layout adopted, or none. */
  foundation?: FoundationSystem | null;
  /** The levels the rows are named by, from the lowest up: what `storeys.ts` reads a member's storey against. */
  levels?: string[];
  /** The storey each of those between two floors stands in. */
  mid?: MidStorey;
  /** The regulation the rows are computed with. */
  code: string;
  /** Where the forces came from: the design combinations, or the result on screen when none is solved. */
  basis: 'combinations' | 'single' | 'none';
  combos: number;
  /** The members in concrete the rows leave out, and why. */
  left?: LeftOut[];
}

const DEFAULT_FC = 25;

/** The options the design data state for the sheets, as `RcSheetsData` carries them. */
export function optionsView(o: DesignOptions = {}): Pick<RcSheetsData, 'torsion' | DesignOptionFlag> {
  return { torsion: o.torsion ?? 'equilibrium', ...Object.fromEntries(DESIGN_OPTION_FLAGS.filter((k) => o[k]).map((k) => [k, true])) };
}

/** The sheets' data with the design options read in; adopted bars saved before adoptions were stamped count as set by hand, stamped with the code and seismic option in force. */
export function rcSheetsData(): RcSheetsData {
  const dd = designData(), d = dd.rcSheets;
  const options = optionsView(dd.designOptions);
  if (!d) return { ...defaultRcSheetsData(), ...options };
  const full = { ...defaultRcSheetsData(), ...d, ...options };
  const keys = Object.keys(full.adopted);
  if (full.adoptedCode || !keys.length) return full;
  const code = codeOf(full);
  return { ...full, edited: [...new Set([...(full.edited ?? []), ...keys])], ...adoptionStamp(full, code) };
}

const seismicIn = (d: Pick<RcSheetsData, 'seismic'>, code: SheetCode): boolean => d.seismic === true && rulesFor(code).seismic;

/** What the texts of the seismic design are of: chapter 18, chapter 21 of E.060 or INPRES-CIRSOC 103 Parte II, which CIRSOC 201 takes when it is turned on. */
export function seismicTexts(): '' | '21' | '103' {
  void modelStore.designData;
  const code = sheetCode();
  if (code === 'e060-2009') return '21';
  return code === 'cirsoc201-2025' && (rcSheetsData().seismic !== true || inpres103Settings(code)) ? '103' : '';
}

/** Chapter 18 against the model's loads: recommended where a seismic case carries loads and it is off, questioned where it is on with none; nothing under a code the sheets have no such chapter for. */
export function seismicAdvice(): 'recommend' | 'withoutLoads' | null {
  void modelStore.designData; void modelStore.model.loadCases; void modelStore.model.loads;
  if (!rulesFor(sheetCode()).seismic) return null;
  const on = rcSheetsData().seismic === true, loads = hasSeismicLoads();
  return loads && !on ? 'recommend' : on && !loads ? 'withoutLoads' : null;
}

/** The design data the proposals read, as one string: another one proposes other bars. */
export function proposalBasis(dd: ProjectDesignData = designData()): string {
  return JSON.stringify({
    fy: dd.rebarFy, stirrup: dd.stirrupDiaMm, covers: dd.covers, control: dd.executionControl !== false, long: dd.longDiametersMm, ties: dd.stirrupDiametersMm,
    slab: dd.slabDiametersMm, floor: dd.minTieSpacingMm, aggregate: dd.maxAggregateMm, wall: dd.wallDiametersMm, byElement: dd.coverByElement ?? null, slabBase: dd.slabBase ?? null,
    options: optionsView(dd.designOptions), ends: dd.columnEndZones === true, lateral: dd.lateralSystem ?? null, ...(dd.seismic?.e060System ? { e060: dd.seismic.e060System } : {}), ...(dd.seismic?.inpres103 ? { inpres103: dd.seismic.inpres103 } : {}), deflection: dd.designOptions?.deflection ?? null,
    ...((k) => (k ? { criteria: k } : {}))(criteriaKey(dd.designOptions?.criteria)),
  });
}

/** The soil and the property lines, which only the footings' proposals read, as one string. */
export function foundationBasis(dd: ProjectDesignData = designData()): string {
  return JSON.stringify({ bearing: dd.presumedBearingKPa, ...(dd.presumedPile ? { pile: dd.presumedPile } : {}), lines: dd.propertyLines ?? null });
}

/** A basis stored before the soil and the property lines had one of their own still holds the members' proposals it was written for. */
function sameProposalBasis(stored: string | undefined): boolean {
  const now = proposalBasis();
  if (stored === now || !stored) return stored === now;
  try {
    const { bearing: _b, pile: _p, lines: _l, ...rest } = JSON.parse(stored) as Record<string, unknown>;
    return JSON.stringify(rest) === now;
  } catch { return false; }
}

/** What adopted proposals hold under: the code, whether the seismic provisions apply, the proposals' logic and the design data they read. */
const adoptionStamp = (d: Pick<RcSheetsData, 'seismic'>, code: SheetCode): Pick<RcSheetsData, 'adoptedCode' | 'adoptedSeismic' | 'adoptedLogic' | 'adoptedBasis' | 'adoptedFoundationBasis'> =>
  ({ adoptedCode: code, adoptedSeismic: seismicIn(d, code) ? true : undefined, adoptedLogic: RC_SHEETS_LOGIC, adoptedBasis: proposalBasis(), adoptedFoundationBasis: foundationBasis() });

/** A footing adopted while no layout is: the layout shown then is adopted with it, since a footing's bars belong to its layout. */
const withPreviewedLayout = (d: RcSheetsData, keys: readonly string[]): RcSheetsData =>
  foundationSystem(d) === null && keys.some(isFootingKey) ? { ...d, foundationSystem: footingPreview.system } : d;

/** The sheets' own data, without the options the design data hold (an older project kept them here). */
function ownSheets(d: Partial<RcSheetsData>): StoredRcSheets {
  const { torsion: _t, faces: _f, flange: _l, seismic: _s, bentBars: _b, slabBentBars: _sb, spiral: _sp, ...own } = d;
  return own as StoredRcSheets;
}

function save(next: RcSheetsData): void {
  patchOwnDesignData({ rcSheets: ownSheets(next) });
}

export const saveRcSheetsData = save;

/** Bars set for a row: by hand (the editor), kept whatever the code; `null` goes back to the proposal. */
export function setAdopted(key: string, value: Adopted | null, byHand = true): void {
  const d = value ? withPreviewedLayout(rcSheetsData(), [key]) : rcSheetsData();
  const code = sheetCode();
  const adopted = { ...(byHand ? d.adopted : liveAdopted(d, code)) };
  const edited = new Set(d.edited ?? []);
  if (value) { adopted[key] = JSON.parse(JSON.stringify(value)) as Adopted; if (byHand) edited.add(key); else edited.delete(key); } else { delete adopted[key]; edited.delete(key); }
  save({ ...d, adopted, ...(edited.size ? { edited: [...edited] } : { edited: undefined }), ...(byHand ? {} : adoptionStamp(d, code)) });
}

export function adoptAll(rows: ReadonlyArray<{ key: string; proposed: unknown }>): void {
  const d = withPreviewedLayout(rcSheetsData(), rows.map((r) => r.key));
  const live = liveAdopted(d, sheetCode());
  const adopted = { ...live };
  for (const r of rows) if (!adopted[r.key]) adopted[r.key] = JSON.parse(JSON.stringify(r.proposed)) as Adopted;
  save({ ...d, adopted, ...adoptionStamp(d, sheetCode()) });
}

/** The adopted bars that hold under `code`: those set by hand always, the adopted proposals only under the code, seismic option, proposals' logic and design data they were adopted for. */
export function liveAdopted(d: RcSheetsData, code: SheetCode): Record<string, Adopted> {
  if (!d.adoptedCode) return d.adopted;
  const edited = new Set(d.edited ?? []);
  const members = d.adoptedCode === code && (d.adoptedSeismic === true) === seismicIn(d, code) && d.adoptedLogic === RC_SHEETS_LOGIC && sameProposalBasis(d.adoptedBasis);
  if (!members) return Object.fromEntries(Object.entries(d.adopted).filter(([k]) => edited.has(k)));
  if (d.adoptedFoundationBasis === undefined || d.adoptedFoundationBasis === foundationBasis()) return d.adopted;
  return Object.fromEntries(Object.entries(d.adopted).filter(([k]) => !isFootingKey(k) || edited.has(k)));
}

/** The rows the engineer edited by hand. */
export const editedKeys = (): ReadonlySet<string> => new Set(rcSheetsData().edited ?? []);

const FROM_LOAD_FAMILY: Record<LoadFamilyChoice, SheetCode> = {
  cirsoc: 'cirsoc201-2025',
  eurocode: 'en1992-1-1',
  uk: 'bs-en1992-1-1',
  us: 'aci318-19',
  turkey: 'ts500-2000',
  ecuador: 'aci318-19',
  brazil: 'nbr6118-2023',
  mexico: 'ntc-concreto-2023',
  india: 'is456-2000',
  colombia: 'nsr10-c-2010',
  peru: 'e060-2009',
  bangladesh: 'bnbc2020-concrete',
  pakistan: 'aci318-19',
  chile: 'ds60-2011',
  bolivia: 'aci318-19',
  vietnam: 'tcvn5574-2018',
  indonesia: 'sni2847-2019',
};
const FROM_PROJECT: Record<string, SheetCode> = { aci318: 'aci318-19', ec2: 'en1992-1-1', 'ec2-uk': 'bs-en1992-1-1' };

/** The code the sheets design to: the one chosen for them, else the project's concrete code. */
export function sheetCode(): SheetCode {
  return codeOf(designData().rcSheets);
}

/** The seismic settings with the two factors E.060 fixes (21.7.2.1, 21.6.2.2) in place of the project's, when it is the sheets' code. */
/** The edition and the frame INPRES-CIRSOC 103 Parte II is read with, where the project takes its earthquake rules from it. */
export const inpres103Settings = (code: SheetCode = sheetCode()) => (code === 'cirsoc201-2025' ? seismicSettings().inpres103 : undefined);

export const capacitySettings = (code: SheetCode = sheetCode()): SeismicDesignSettings => (code === 'e060-2009' ? { ...seismicSettings(), ...E060_JOINT } : seismicSettings());

/** The sheet of a concrete code whose country has no load codes of its own here (Spain, Italy): the load family cannot name it. */
function designOnlySheet(adapterId: string | null | undefined): SheetCode | undefined {
  const home = jurisdictionOfOption(adapterId ?? '');
  return home && !home.loadFamily ? sheetCodeOfOption(adapterId) : undefined;
}

function codeOf(d: Pick<RcSheetsData, 'code'> | undefined): SheetCode {
  const own = d?.code;
  if (own && SHEET_CODES[own]) return own;
  return FROM_PROJECT[designData().foreignCodes?.concrete ?? ''] ?? designOnlySheet(regulationsStore.roles.concrete?.adapterId) ?? FROM_LOAD_FAMILY[loadFamilyOfRegulations(regulationsStore.roles) ?? 'cirsoc'];
}

export function setSheetCode(code: SheetCode): void {
  save({ ...rcSheetsData(), code });
}

/** One of the design options in the design data: the design it fed is retired and the sheets are out of date. */
function setDesignOptions(next: DesignOptions, seismic?: SeismicDesignSettings): void {
  const { designOptions: _, rcSheets, ...rest } = storedDesignData();
  setDesignData({ ...rest, ...(rcSheets ? { rcSheets: ownSheets(rcSheets) } : {}), ...(seismic ? { seismic } : {}), designOptions: next });
}

export function setTorsionMode(torsion: TorsionMode): void {
  setDesignOptions({ ...designData().designOptions, torsion });
}

/** The project's denser column ends (`columnEndZones`), the same setting the design reads. */
export function setColumnEndZones(on: boolean): void {
  const d = { ...storedDesignData() };
  if (on) d.columnEndZones = true; else delete d.columnEndZones;
  setDesignData(d);
}

/** The deflection settings with `patch` merged in; a field set to undefined goes back to its default. */
export function setDeflectionSettings(patch: Partial<DeflectionSettings>): void {
  const merged: Record<string, unknown> = { ...designData().designOptions?.deflection, ...patch };
  for (const k of Object.keys(merged)) if (merged[k] === undefined) delete merged[k];
  const deflection = readDeflectionSettings(merged);
  const { deflection: _, ...rest } = designData().designOptions ?? {};
  setDesignOptions({ ...rest, ...(deflection ? { deflection } : {}) });
}

/** The options for the alternatives offered where a row has no arrangement; `null` drops one. */
export function setAlternativeOptions(patch: { [K in keyof AlternativeOptions]?: AlternativeOptions[K] | null }): void {
  const cur = { ...designData().designOptions?.alternatives };
  for (const [k, v] of Object.entries(patch)) { if (v === null || v === undefined) delete (cur as Record<string, unknown>)[k]; else (cur as Record<string, unknown>)[k] = v; }
  const next: DesignOptions = { ...designData().designOptions };
  if (Object.keys(cur).length) next.alternatives = cur; else delete next.alternatives;
  setDesignOptions(next);
}

/** One Stabileo criterion as stated, in the unit it is shown in; `null` or its default drops it. */
export function setCriterion(id: CriterionId, value: number | null): void {
  const next: DesignOptions = { ...designData().designOptions };
  const merged = readCriteria({ ...next.criteria, [id]: value ?? CRITERIA[id].value });
  if (merged) next.criteria = merged; else delete next.criteria;
  setDesignOptions(next);
}

/** Every Stabileo criterion back to its default. */
export function resetCriteria(): void {
  const { criteria: _, ...rest } = designData().designOptions ?? {};
  setDesignOptions(rest);
}

/** The Stabileo criteria the sheets design with. */
export const sheetCriteria = () => criteriaOf(designData().designOptions?.criteria);

/** The beams that take the slab as their flange: those listed, or every beam when `beams` is null. */
export function setFlangeBeams(beams: readonly number[] | null): void {
  const next: DesignOptions = { ...designData().designOptions };
  if (beams === null) delete next.flangeBeams; else next.flangeBeams = [...new Set(beams)];
  setDesignOptions(next);
}

export function setRcOption(option: DesignOptionFlag, on: boolean): void {
  const next: DesignOptions = { ...designData().designOptions };
  if (on) next[option] = true; else delete next[option];
  const own = seismicSettings(), starts = option === 'seismic' && on && sheetCode() === 'cirsoc201-2025' && !own.inpres103;
  setDesignOptions(next, starts ? { ...own, inpres103: DEFAULT_103 } : undefined);
}

/** One line laid out with bent bars (`true`), without them (`false`), or as the project says (`null`); its adopted proposal, unless edited by hand, goes with the old choice. */
export function setLineBentBars(key: string, on: boolean | null): void {
  const d = rcSheetsData();
  const bentLines = { ...d.bentLines };
  if (on === null) delete bentLines[key]; else bentLines[key] = on;
  const adopted = { ...d.adopted };
  if (!(d.edited ?? []).includes(key)) delete adopted[key];
  save({ ...d, adopted, bentLines: Object.keys(bentLines).length ? bentLines : undefined });
}

/** The storey a height stands in, by name: the highest level at or below it, as a stair is the stair of the floor it leaves. */
function storeyBelowNamer(): (z: number) => string {
  const named = storeyNamer(), zs = storeyElevations().sort((p, q) => p - q);
  return (z) => { const below = zs.filter((v) => v <= z + 0.05); return named(below.length ? below[below.length - 1]! : z); };
}

const zOf = (n: string) => (n.startsWith('+') ? Number(n.slice(1)) : NaN);

function midOf(levels: readonly string[]): MidStorey {
  const grid = sortedLevels(modelStore.grid);
  const floors = grid.length ? grid.map(({ name, z }) => ({ name, z })) : memberElevations().map((z, i) => ({ name: defaultLevelName(i), z }));
  const known = new Set(floors.map((f) => f.name));
  return midStoreys(levels.filter((l) => !known.has(l)).map((name) => ({ name, z: zOf(name) })), floors);
}

/** The levels' names from the lowest up, those the rows name besides the grid's or the members' by their elevation. */
function levelsUp(named: Iterable<string | undefined>): string[] {
  const grid = sortedLevels(modelStore.grid).map((l) => l.name);
  const known = grid.length ? grid : memberElevations().map((_, i) => defaultLevelName(i));
  const extra = [...new Set([...named].filter((x): x is string => !!x && !known.includes(x)))];
  extra.sort((a, b) => (Number.isFinite(zOf(a)) && Number.isFinite(zOf(b)) ? zOf(a) - zOf(b) : a.localeCompare(b, undefined, { numeric: true })));
  return [...known, ...extra];
}

function levelName(id: string | undefined, namer: (z: number) => string): string | undefined {
  if (!id) return undefined;
  if (id.startsWith('z:')) return namer(Number(id.slice(2)));
  return modelStore.grid?.levels.find((l) => l.id === id)?.name ?? id;
}

const isDeadCase = (type: string) => type.toUpperCase() === 'D';

export { memberCover };

/** The top bars a slab joint's depth is read to, mm: the thickest its level's slabs adopt on top, else the thickest the project allows them. */
export function topBarAt(slabs: readonly SlabRow[], level: string | undefined, allowed: readonly number[]): number {
  const tops = slabs.filter((r) => (r.level ?? '') === (level ?? '')).flatMap((r) => [r.adopted.topX.dia, r.adopted.topY.dia]).filter((x) => x > 0);
  return tops.length ? Math.max(...tops) : Math.max(0, ...allowed) || 12;
}

export function designSets(): { sets: DemandSet[]; basis: SheetRows['basis']; dead: AnalysisResults3D[] } {
  const combos = modelStore.combinations;
  const deadIds = modelStore.model.loadCases.filter((c) => isDeadCase(c.type) && resultsStore.perCase3D.has(c.id)).map((c) => c.id);
  const dead = deadIds.map((id) => resultsStore.perCase3D.get(id)!);
  const solved = activePerCombo3D();
  const quake = seismicCaseIds();
  if (solved.size) {
    const sets = [...solved].map(([id, result]) => {
      const c = combos.find((x) => x.id === id);
      const factors = c?.factors ?? [];
      return { name: c?.name ?? `#${id}`, result, deadFactors: deadIds.map((d) => factors.filter((f) => f.caseId === d).reduce((s, f) => s + f.factor, 0)), seismic: factors.some((f) => quake.has(f.caseId) && f.factor !== 0), ...swayParts(factors, result) };
    });
    return { sets, basis: 'combinations', dead };
  }
  const r = activeResultSet3D();
  return r ? { sets: [{ name: '—', result: r }], basis: 'single', dead: [] } : { sets: [], basis: 'none', dead: [] };
}

/** Whether a member takes the slab as its flange: every one, or those of the beams the design data lists. */
function flangeFilter(): (elementId: number) => boolean {
  const listed = designData().designOptions?.flangeBeams;
  if (!listed) return () => true;
  const ids = new Set(listed.flatMap((g) => modelStore.model.groups.get(g)?.members.elements ?? []));
  return (id) => ids.has(id);
}

function attachGravityShear(beams: readonly BeamDemand[]): void {
  const types = new Map(modelStore.model.loadCases.map((c) => [c.id, c.type]));
  const gravity = sheetCode() === 'e060-2009' ? E060_GRAVITY : seismicGravityFactors(modelStore.model.loadCases, modelStore.model.combinations);
  const solved = GRAVITY_TYPES.every((t) => !modelStore.model.loadCases.some((c) => c.type === t) || [...types].some(([id, ty]) => ty === t && resultsStore.perCase3D.has(id)));
  for (const d of beams) {
    const ids = d.memberKeys?.map((k) => Number(k.slice(1))) ?? [];
    const first = modelStore.elements.get(ids[0] ?? -1), last = modelStore.elements.get(ids[ids.length - 1] ?? -1);
    if (!first || !last || !d.line || !solved) { d.gravityShear = NaN; continue; }
    const vg = gravityEndShears(resultsStore.perCase3D, (id) => types.get(id), { i: first.id, iAtJ: first.nodeI !== d.line.startNode, j: last.id, jAtI: last.nodeJ !== d.line.endNode }, 'Vz', gravity);
    d.gravityShear = Math.max(Math.abs(vg[0]), Math.abs(vg[1]));
  }
}

/** A ribbed slab's solid heads round its columns: their depth, m; null where it has none. */
function headDepth(g: { data?: unknown } | undefined): number | null {
  const zones = (g?.data as { surface?: { zones?: Array<{ thickness?: number; kind?: string }> } } | undefined)?.surface?.zones ?? [];
  const ts = zones.filter((z) => z.kind === 'drop' && (z.thickness ?? 0) > 0).map((z) => z.thickness!);
  return ts.length ? Math.max(...ts) : null;
}

/** A ribbed slab's topping, m: the thickness its slab rows read where solid heads make its shells differ. */
function toppingOf(g: { data?: unknown }): number | null {
  const d = g.data as { typology?: string; ribs?: { c: number } } | undefined;
  return (d?.typology === 'joist' || d?.typology === 'waffle') && d.ribs ? d.ribs.c : null;
}

/** The ribbed slabs' rib members, each slab's with its ribs' section, spacing and ways (`slab-ribs.ts`). */
function ribSystemsOf(groups: DemandInput['groups']): RibSystemInput[] {
  const out: RibSystemInput[] = [];
  for (const g of modelStore.model.groups.values()) {
    if (g.kind !== RIB_GROUP_KIND) continue;
    const slabId = (g.data as { slab?: number } | undefined)?.slab;
    const slab = slabId === undefined ? undefined : modelStore.model.groups.get(slabId);
    const data = slab?.data as { typology?: string; ribs?: { h: number; c: number; spacing: number; rib: number } } | undefined;
    if (!slab || !data?.ribs || (data.typology !== 'joist' && data.typology !== 'waffle')) continue;
    const sys = ribSystem(data as never, spanAngleOf(data as never) ?? 0);
    if (!sys) continue;
    const elements = (g.members.elements ?? []).filter((id) => inConcrete(modelStore.elements.get(id)?.materialId));
    if (!elements.length) continue;
    const level = groups.find((x) => x.id === slab.id)?.level;
    out.push({ slab: slab.id, name: slab.name, ...(level ? { level } : {}), typology: data.typology, bw: data.ribs.rib, h: data.ribs.h, hf: data.ribs.c, spacing: data.ribs.spacing, drop: sys.drop, angles: sys.angles, elements });
  }
  return out;
}

function demandInput(sets: DemandSet[], dead: AnalysisResults3D[], opts: { faces: boolean; flange: boolean; flangeIn: (elementId: number) => boolean; swayKMin: number }): DemandInput {
  const supportsByNode = new Map([...modelStore.supports.values()].map((s) => [s.nodeId, s]));
  const namer = storeyNamer();
  const holesOf = new Map(slabOutlines().filter((o) => o.holes?.length).map((o) => [o.id, o.holes!] as const));
  const groups: DemandGroup[] = physicalGroups().map((g) => {
    const rc = routeOf(g.physical.kind, g.physical.typology) === 'rc';
    return {
      id: g.id, name: g.name, kind: g.physical.kind, level: levelName(g.physical.levelFrom, namer), ...(g.physical.stair || (g.physical.kind === 'slab' && g.physical.provenance === 'inferred') ? { stair: true } : {}),
      ...(g.physical.typology ? { typology: g.physical.typology } : {}),
      ...(g.physical.openings?.length ? { openings: g.physical.openings } : {}),
      ...(g.physical.kind === 'slab' && holesOf.get(g.id)?.length ? { holes: holesOf.get(g.id) } : {}),
      elements: rc ? (g.members.elements ?? []).filter((id) => inConcrete(modelStore.elements.get(id)?.materialId)) : [],
      quads: rc ? (g.members.quads ?? []).filter((id) => inConcrete(modelStore.quads.get(id)?.materialId)) : [],
      plates: rc ? (g.members.plates ?? []).filter((id) => inConcrete(modelStore.plates.get(id)?.materialId)) : [],
    };
  });
  const noFlange = new Set(groups.filter((g) => g.kind === 'beam' && flangeless(g.typology)).flatMap((g) => g.elements));
  const soft = seismicSettings().softStoreys;
  const covers = designData(), supports = new Map<number, ReturnType<typeof computeBeamCriticalSections>>();
  const supportOf = (id: number) => {
    if (!supports.has(id)) {
      const e = modelStore.elements.get(id), sec = e ? modelStore.sections.get(e.sectionId) : undefined;
      supports.set(id, computeBeamCriticalSections(id, modelStore.nodes as never, modelStore.elements as never, modelStore.sections as never, modelStore.supports as never,
        { b: sec?.b ?? 0.2, h: sec?.h ?? 0.4, cover: covers.covers.beam, stirrupDia: covers.stirrupDiaMm }));
    }
    return supports.get(id);
  };
  const storeys = sheetStoreys(groups.filter((g) => g.kind === 'column').flatMap((g) => g.elements), sets, opts.swayKMin);
  return {
    nodes: modelStore.nodes, elements: modelStore.elements as never, sections: modelStore.sections as never,
    supportNodes: new Set(supportsByNode.keys()),
    storeyOf: (id) => storeys.get(id),
    ...(soft.levels.length ? { softStorey: (kind, zTop) => (storeyOf(soft.levels, zTop) === null ? null : softFactor(soft, kind)) } : {}),
    shells: { nodes: modelStore.nodes, quads: modelStore.quads, plates: modelStore.plates },
    groups, sets, dead, faces: opts.faces,
    ...((fm) => ((f, sb) => ({ slabSides: (id: number) => ((g) => (g && g !== 'unknown' ? g.sides.length : 0))(f.get(id)), slabsBeside: (id: number) => sb.get(id), ...(opts.flange ? { flangeSides: (id: number) => (opts.flangeIn(id) && !noFlange.has(id) ? ((g) => (g === 'unknown' ? g : g?.sides ?? []))(f.get(id)) : undefined) } : {}) }))(beamFlangeSides(fm), beamSlabsBeside(fm)))({ nodes: modelStore.nodes, elements: modelStore.elements, sections: modelStore.sections, quads: concreteQuads() }),
    faceOffset: (id, end) => supportOf(id)?.[end === 'i' ? 'start' : 'end'].halfDepth ?? 0,
    outerFace: (id, end) => supportOf(id)?.[end === 'i' ? 'start' : 'end'].insertion?.outer,
    levelZs: storeyElevations(),
    levelAt: namer,
    axesOf: memberAxes,
    psi: (id) => computeJointPsiFromModel(id, modelStore.nodes as never, modelStore.elements as never, modelStore.sections as never, modelStore.materials as never, supportsByNode as never),
  };
}

/** The shells a beam may take as its flange: concrete slabs, never a steel deck or a timber panel beside it. */
const concreteQuads = () => new Map([...modelStore.quads].filter(([, q]) => inConcrete((q as { materialId?: number }).materialId)));

/**
 * A member of steel, timber or another metal is none of the sheets' business; one with no strength
 * recorded is read as concrete unless its modulus rules concrete out (an OSB sheathing panel, 3800 MPa).
 */
export function inConcrete(materialId: number | undefined): boolean {
  const material = materialId !== undefined ? (modelStore.materials.get(materialId) as { e?: number } | undefined) : undefined;
  const family = materialFamilyOf(material as never, catalogueGradeFamily).family;
  if (family === 'concrete') return true;
  if (family !== 'unknown') return false;
  const e = material?.e;
  return e === undefined || !Number.isFinite(e) || (e >= CONCRETE_E_BAND_MPA.min && e <= CONCRETE_E_BAND_MPA.max);
}

const fcOfMaterialId = (id: number | undefined) => sheetStrength(sheetCode(), id !== undefined ? modelStore.materials.get(id) : undefined) ?? DEFAULT_FC;

/** The weakest concrete among a member's elements: one stronger piece must not lend its strength to the rest. */
function fcOfElements(ids: readonly number[] | undefined): number {
  const fcs = (ids ?? []).flatMap((id) => { const e = modelStore.elements.get(id); return e ? [fcOfMaterialId(e.materialId)] : []; });
  return fcs.length ? Math.min(...fcs) : DEFAULT_FC;
}

function fcOfShells(quads: number[], plates: number[]): number {
  const ids = [...quads.map((q) => modelStore.quads.get(q)), ...plates.map((p) => modelStore.plates.get(p))].flatMap((sh) => (sh ? [(sh as { materialId: number }).materialId] : []));
  return ids.length ? Math.min(...ids.map(fcOfMaterialId)) : DEFAULT_FC;
}

const demandCache = new WeakMap<object, { beams: ReturnType<typeof beamDemands>; columns: ReturnType<typeof columnDemands>; slabs: ReturnType<typeof slabDemands>; levels: LevelGeometry[]; walls: ReturnType<typeof wallDemands>; punching: ReturnType<typeof punchingDemands>; ribs: ReturnType<typeof ribDemands>; groupsRev: unknown; opts: string; frameCases?: FrameCases103 }>();

const rowCache = new WeakMap<object, Map<string, SheetRow>>();
/** Each foundation layout designed for these footings' demands, by what it was designed with: one already compared is not designed again when another is looked at. */
const layoutCache = new WeakMap<object, Map<string, FootingRow[]>>();
const lineCache = new WeakMap<object, { k: string; v: LineLayout }>();

function cachedLine(anchor: object, inputs: unknown, compute: () => LineLayout): LineLayout {
  const k = JSON.stringify(inputs);
  const hit = lineCache.get(anchor);
  if (hit && hit.k === k) return hit.v;
  const v = compute();
  lineCache.set(anchor, { k, v });
  return v;
}

function cached<D extends object, R extends SheetRow>(demand: D, inputs: unknown, compute: () => R): R {
  const k = JSON.stringify(inputs);
  let m = rowCache.get(demand);
  if (!m) { m = new Map(); rowCache.set(demand, m); }
  const hit = m.get(k);
  if (hit) return hit as R;
  const row = compute();
  if (m.size > 4) m.clear();
  m.set(k, row);
  return row;
}

/** The element size the wall sheets read a wall's in-plane moment at, m. */
export const WALL_MESH_SIZE = 0.5;

const loadedByHand = (key: string) => modelStore.loads.some((l) => (l.type === 'surface3d' || l.type === 'thermalQuad3d')
  && `${(l.data as { on?: string }).on === 'plate' ? 'p' : 'q'}${(l.data as { quadId: number }).quadId}` === key && (l.data as { fromDef?: number }).fromDef === undefined);

/**
 * The walls the sheets cannot read yet: with no mesh or an out-of-date one, or whole as one element
 * (a storey-high quad has no in-plane moment to speak of), unless a load put on that element by hand
 * would be lost with it.
 */
export function wallsToMeshForSheets(): number[] {
  return physicalPlates().filter((p) => {
    if (p.physical.kind !== 'wall') return false;
    if (plateStatus(p.id) !== 'current') return true;
    const keys = plateShellKeys(p.id);
    return keys.length === 1 && !loadedByHand(keys[0]!);
  }).map((p) => p.id);
}

/** Those walls meshed now at `WALL_MESH_SIZE` at most, whatever "mesh before analysis" says. One undo step; how many. */
export function meshWallsForSheets(): number {
  const ids = wallsToMeshForSheets();
  if (!ids.length) return 0;
  const meshedAgain = new Set(ids.flatMap(plateShellKeys));
  const plans = ids.map(id => {
    const wall = plateEntry(id);
    return wall ? planPlateMesh(id, { size: Math.min(wall.surface.mesh.size, WALL_MESH_SIZE) }, { meshedAgain }) : null;
  }).filter((p): p is PlateMeshPlan => !!p && p.localLoads === 0);
  const report = applyPlateMeshes(plans);
  if (report.analysisBlock) {
    uiStore.toast(report.analysisBlock, 'error');
    return 0;
  }
  if (report.refused.length) uiStore.toast(tp('plates.meshRefusedSome', { n: report.refused.length }), 'error');
  if (!report.plates) return 0;
  const pending = new Set(wallsToMeshForSheets());
  return plans.filter(p => !pending.has(p.id)).length;
}

/** What a row is designed again with besides its demand: another concrete, MPa, or other diameters allowed for its stirrups and ties, mm. */
export interface RedesignWith { fc?: number; ties?: readonly number[] }
/** A row designed again from its demand with other dimensions or concrete, its context as the last build had it; by row key. */
export interface Redesign {
  (demand: never, o?: RedesignWith): SheetRow;
  /** A rejection that can be established before designing the trial reinforcement. */
  rejectsShrink?: (demand: never) => boolean;
}
export const redesignerOf = (key: string): Redesign | undefined => shown.redesigners.get(key);

/** A physical beam designed again whole, every span with another width, depth or concrete: its line and the spans as the line lays them out; by line group. */
export type LineRedesign = (o: RedesignWith & { b?: number; h?: number }) => { line: LineLayout; spans: BeamRow[]; status: RowStatus };
export const lineRedesignerOf = (group: number): LineRedesign | undefined => shown.lineRedesigners.get(group);

/** A line laid out again with other bars, as the last build read its demands: what its drawing shows while a bar end is dragged, before the bars are adopted. */
export type LinePreview = (bars: LineAdopted) => LineLayout;
export const linePreviewOf = (key: string): LinePreview | undefined => shown.linePreviews.get(key);

/** The concrete a row was designed with, MPa, as the last build read it. */
export const concreteOfRow = (key: string): number | undefined => shown.rowFc.get(key);

const noRedesigners = () => ({ redesigners: new Map<string, Redesign>(), lineRedesigners: new Map<number, LineRedesign>(), linePreviews: new Map<string, LinePreview>(), rowFc: new Map<string, number>() });
const shown = noRedesigners();

/** Drops the redesigners and concretes of the last build, which hold its demands alive. */
export function forgetRedesigners(): void {
  for (const m of Object.values(shown)) m.clear();
}

const withRedesign = <C extends { mat: { fc: number; fy: number } }>(ctx: C, o?: RedesignWith): C =>
  ({ ...ctx, ...(o?.fc ? { mat: { ...ctx.mat, fc: o.fc } } : {}), ...(o?.ties ? { tieDiameters: o.ties } : {}) });

import type { SheetProgress } from './rc-sheets-progress.svelte';
export type { SheetProgress };

/** Whether the model has a physical member the sheets design: a slab or wall plate counts, whatever bars are still unread. */
export function sheetsHavePhysical(): boolean {
  return physicalModelReadable();
}

/** The rows the structure would have with `trial` adopted: nothing is saved, and the rows shown keep their own redesigners. */
export const trialRowsSteps = (fmt: Fmt, trial: Readonly<Record<string, Adopted>>): Generator<SheetProgress, SheetRows, void> => sheetRowsSteps(fmt, trial);

/** The bars in force and those of `next`, as the sheets' own proposals: a later change of code or design data lets them go. */
export function adoptTogether(next: Readonly<Record<string, Adopted>>): void {
  const d = rcSheetsData();
  save({ ...d, adopted: JSON.parse(JSON.stringify({ ...liveAdopted(d, sheetCode()), ...next })) as Record<string, Adopted>, ...adoptionStamp(d, sheetCode()) });
}

/** The same bars set by hand on several rows, one undo step. */
export function setAdoptedOn(keys: readonly string[], value: Adopted): void {
  const d = withPreviewedLayout(rcSheetsData(), keys);
  const adopted = { ...d.adopted };
  for (const k of keys) adopted[k] = JSON.parse(JSON.stringify(value)) as Adopted;
  save({ ...d, adopted, edited: [...new Set([...(d.edited ?? []), ...keys])] });
}

/** The sheets' rows at once (`sheetRowsSteps` run to its end). */
export function buildSheetRows(fmt: Fmt = makeFmt(',')): SheetRows {
  const it = sheetRowsSteps(fmt);
  for (let r = it.next(); ; r = it.next()) if (r.done) return r.value;
}

/**
 * The sheets' rows, step by step: a step after each family's forces are read and after each member
 * is designed, saying how far it has got, so a caller can let the page draw between steps
 * (`rc-sheets-view.svelte.ts`). The rows are those of `buildSheetRows`.
 */
export function* sheetRowsSteps(fmt: Fmt = makeFmt(','), trial?: Readonly<Record<string, Adopted>>): Generator<SheetProgress, SheetRows, void> {
  const { sets, basis, dead } = designSets();
  const code = sheetCode();
  const rules = rulesFor(code);
  const codeName = SHEET_CODES[code].name;
  if (!sets.length) return { beam: [], line: [], column: [], slab: [], slabPlan: [], wall: [], punching: [], footing: [], stair: [], code: codeName, basis, combos: 0 };
  const dd = { ...sheetAssumptionDefaults, ...designData() };
  const adoptedNow = trial ?? liveAdopted(rcSheetsData(), code);
  const data = rcSheetsData();
  const key = basis === 'combinations' ? resultsStore.perCombo3D : sets[0]!.result;
  const groupsRev = modelStore.model.groups;
  const crit = criteriaOf(dd.designOptions?.criteria);
  const opts = { faces: data.faces === true, flange: data.flange === true, flangeIn: flangeFilter(), swayKMin: rules.swayFloor ? crit.columnSwayKMin : 1 };
  const european = !!ec2SetOf(code);
  const liveShare = dd.designOptions?.deflection?.sustained;
  const inpres = seismicIn(data, code) ? inpres103Settings(code) : undefined;
  const optsKey = JSON.stringify({ ...opts, soft: seismicSettings().softStoreys, european, ...(code === 'e060-2009' ? { e060: true } : {}), ...(inpres ? { inpres: inpres.edition } : {}), liveShare, flangeBeams: designData().designOptions?.flangeBeams ?? null, sets: sets.map((x) => x.name) });
  let dem = demandCache.get(key);
  if (!dem || dem.groupsRev !== groupsRev || dem.opts !== optsKey) {
    const input = demandInput(sets, dead, opts);
    const byGroup = new Map(physicalGroups().map((g) => [g.id, g]));
    yield { phase: 'demands', done: 0, total: 5 };
    const beams = beamDemands(input);
    yield { phase: 'demands', done: 1, total: 5 };
    const columns = columnDemands(input);
    yield { phase: 'demands', done: 2, total: 5 };
    const slabs = slabDemands(input, (g) => { const pg = byGroup.get(g.id); return pg ? physicalThickness(pg) ?? toppingOf(pg) : null; });
    yield { phase: 'demands', done: 3, total: 5 };
    const walls = wallDemands(input);
    yield { phase: 'demands', done: 4, total: 5 };
    const punching = punchingDemands(input);
    const ribs = ribDemands(input, ribSystemsOf(input.groups));
    const levels = [...new Set(slabs.map((d) => d.level ?? ''))].map((name) =>
      levelGeometry(input, name, floorHeight(slabs.flatMap((d) => ((d.level ?? '') === name && d.bounds ? [d.bounds] : []))) ?? 0));
    const offFloor = [...new Map(slabs.flatMap((d) => {
      const floor = levels.find((l) => l.level === (d.level ?? ''))?.z;
      return d.bounds && floor !== undefined && Math.abs(d.bounds.z - floor) >= 0.005 ? [[`${d.level ?? ''}@${Math.round(d.bounds.z * 100)}`, [d.level ?? '', d.bounds.z] as const]] : [];
    })).values()].map(([name, z]) => levelGeometry(input, name, z));
    attachService(input, beams, slabs, [...levels, ...offFloor], (g) => { const pg = byGroup.get(g.id); return pg ? physicalThickness(pg) ?? toppingOf(pg) : null; }, european, liveShare);
    attachGravityShear(beams);
    let frameCases: FrameCases103 | undefined;
    if (inpres) {
      const types = new Map(modelStore.model.loadCases.map((c) => [c.id, c.type]));
      frameCases = readFrame103(input, beams, columns, [...resultsStore.perCase3D].map(([id, result]) => ({ id, type: types.get(id) ?? '', result })), activeCombinations(), inpres.edition, walls);
    }
    dem = { beams, columns, slabs, levels, walls, punching, ribs, groupsRev, opts: optsKey, ...(frameCases ? { frameCases } : {}) };
    demandCache.set(key, dem);
  }
  const D = dem;
  const allPiers = storeyPiers(D.walls, D.columns);
  const piers = rules.piers ? allPiers.filter((p) => p.columns.length) : [];
  const supported = new Set([...modelStore.supports.values()].map((x) => x.nodeId));
  let feet = withAdoptedCombined(currentFootingDemands(sets, storeyNamer(), foundationPiers(allPiers, D.walls, D.columns, supported), !!inpres), adoptedNow);
  const chosenSystem = feet.length ? foundationSystem(data) : null;
  const layoutsToDesign = feet.length ? (footingPreview.compare ? FOUNDATION_SYSTEMS : [chosenSystem ?? footingPreview.system]) : [];
  const layoutKey = (sys: FoundationSystem) => JSON.stringify([sys, modelStore.modelVersion, code, fmt(1.5, 1), designInputs, crit.footingMatShare, Object.entries(adoptedNow).filter(([k]) => isFootingKey(k) || k.startsWith('column:') || k.startsWith('line:') || k.startsWith('beam:') || (!!inpres && /^(wall|lintel)/.test(k)))]);
  const { adopted: _a, schedule: _s, edited: _e, ...sheetSettings } = data;
  const designInputs = JSON.stringify([dd, sheetSettings]);
  const layoutMemo = layoutCache.get(key) ?? new Map<string, FootingRow[]>();
  layoutCache.set(key, layoutMemo);
  const toDesign = layoutsToDesign.filter((sys) => sys === chosenSystem || !layoutMemo.has(layoutKey(sys)));
  const total = D.beams.length * 2 + D.columns.length + D.slabs.length + D.walls.length + D.punching.length + toDesign.length * feet.length;
  let done = 0;
  const step = (): SheetProgress => ({ phase: 'design', done: ++done, total });
  const groupsById = new Map(physicalGroups().map((g) => [g.id, g]));
  const groupOf = (k: string) => groupsById.get(Number(k.split(':')[1]));
  const fy = dd.rebarFy;
  const dec = fmt(1.5, 1);
  const e060 = code === 'e060-2009' ? seismicSettings().e060System ?? DEFAULT_E060_SYSTEM : undefined, special = !e060 || frameOf(e060) === 'special';
  const seismic = data.seismic && rules.seismic ? { overstrength: seismicSettings().overstrength, ...(e060 ? { e060 } : {}), ...(inpres ? { inpres } : {}) } : undefined;
  const bentIn = (d: (typeof D.beams)[number]) => data.bentLines?.[`line:${d.line?.group ?? -1}`] ?? data.bentBars === true;
  const coverTable = rules.coverTable ? { coverTable: { control: dd.executionControl !== false } } : {};
  const ties = { tieDiameters: dd.stirrupDiametersMm, minTieSpacing: dd.minTieSpacingMm / 1000, aggregate: dd.maxAggregateMm };
  setBeamAggregate(dd.maxAggregateMm, aggregateShareOf(code), code === 'tcvn5574-2018' ? TOP_CLEAR : 0);
  setRowClearFactor(code === 'cirsoc201-2025' || code === 'aci318-19' ? Math.max(4 / 3, crit.columnRowClear) : code === 'ntc-concreto-2023' ? Math.max(1.5, crit.columnRowClear) : crit.columnRowClear);
  const lowest = Math.min(0, ...(modelStore.grid?.levels ?? []).map((l) => l.z));
  const onGround = (key: string) => {
    const g = groupOf(key), t = g?.physical.typology;
    if (t === 'foundation' || t === 'strap') return true;
    return t === 'tie' && (g?.members.elements ?? []).every((id) => { const e = modelStore.elements.get(id); return !!e && [e.nodeI, e.nodeJ].every((n) => (modelStore.nodes.get(n)?.z ?? 0) <= lowest + 1e-3); });
  };
  const coverOf = (kind: DesignKind, key: string) => memberCover(dd, kind === 'beam' && onGround(key) ? 'footing' : kind, groupOf(key)?.members.elements ?? []);
  /** Chapter 18 for the beams of the lateral system only: a beam declared outside it takes the ordinary rules; one not declared is read as part of it. */
  const lateralBeam = (key: string) => {
    const g = groupOf(key);
    return developsAtFace(spanLateralReading((g?.members.elements ?? []).map((id) => lateralReadingOf(dd.lateralSystem, id, { physicalId: g!.id, kind: 'beam' }))));
  };
  /** A column declared outside the lateral system (§18.14); one not declared is read as part of it. */
  const lateralColumn = (key: string) => {
    const g = groupOf(key);
    return (g?.members.elements ?? []).some((id) => lateralReadingOf(dd.lateralSystem, id, { physicalId: g!.id, kind: 'column' }).role !== 'gravity');
  };
  const defl = dd.designOptions?.deflection ? { deflection: dd.designOptions.deflection } : {};
  if (!trial) forgetRedesigners();
  const { redesigners, lineRedesigners, linePreviews, rowFc } = trial ? noRedesigners() : shown;
  const slabBars = slabMeshBars(dd);
  const baseFaces = Object.entries(dd.slabBase ?? {}).filter((x): x is [string, { diameter: number; spacing: number }] => !!x[1]);
  const slabBase = baseFaces.length ? { base: Object.fromEntries(baseFaces.map(([k, v]) => [k, { dia: v.diameter, spacing: v.spacing }])) } : {};
  const slab: SlabRow[] = [];
  for (const d of D.slabs) {
    const g = groupOf(d.key);
    const ctx = { mat: { fc: fcOfShells(g?.members.quads ?? [], g?.members.plates ?? []), fy }, cover: dd.covers.slab, diameters: slabBars, ...slabBase, ...defl, criteria: crit };
    const a = adoptedNow[d.key] as SlabAdopted | undefined;
    redesigners.set(d.key, ((x: typeof d, o?: RedesignWith) => withMissingForces(rules.slabRow(x, withRedesign(ctx, o), undefined, fmt), x.missing, x.combos?.length ?? 1)) as Redesign);
    rowFc.set(d.key, ctx.mat.fc);
    slab.push(withMissingForces(cached(d, [code, ctx, a, dec], () => rules.slabRow(d, ctx, a, fmt)), d.missing, d.combos?.length ?? 1));
    yield step();
  }
  const slabSteel = new Map<number, Record<string, ReturnType<typeof slabSteel103>>>();
  if (inpres) for (const d of D.beams) {
    const g = d.line?.group ?? -1;
    slabSteel.set(g, { ...slabSteel.get(g), [d.key]: slabSteel103(d, { slabs: slab, nodes: modelStore.nodes, cover: dd.covers.slab, ...('base' in slabBase ? { through: slabBase.base } : {}) }) });
  }
  const beamCtx = (d: (typeof D.beams)[number]) => ({ mat: { fc: fcOfElements(groupOf(d.key)?.members.elements), fy }, cover: coverOf('beam', d.key), stirrupDia: dd.stirrupDiaMm, diameters: dd.longDiametersMm, ...ties, torsion: data.torsion, ...(seismic && lateralBeam(d.key) ? { seismic, ...(inpres ? { slabSteel: slabSteel.get(d.line?.group ?? -1) ?? {} } : {}) } : {}), ...(bentIn(d) ? { bentBars: true } : {}), ...coverTable, ...defl, criteria: crit });
  const proposals: BeamRow[] = [];
  for (const d of D.beams) {
    const ctx = beamCtx(d);
    proposals.push(cached(d, [code, ctx, undefined, dec, 'proposal'], () => rules.beamRow(d, ctx, undefined, fmt)));
    yield step();
  }
  const byLine = new Map<number, BeamRow[]>();
  for (const r of proposals) { const g = r.demand.line?.group ?? -1; let l = byLine.get(g); if (!l) byLine.set(g, (l = [])); l.push(r); }
  const line: LineLayout[] = [];
  const derived = new Map<string, BeamAdopted>();
  const edited = new Set(data.edited ?? []);
  const linesAdopted = new Set<number>();
  for (const [g, rows] of byLine) {
    const first = rows[0]!;
    const ctx = beamCtx(first.demand);
    const own = adoptedNow[`line:${g}`] as LineAdopted | undefined;
    const la = own && ctx.seismic && !edited.has(`line:${g}`) && own.bent?.some((x) => x.count > 0) ? undefined : own;
    if (la) linesAdopted.add(g);
    const layout = cachedLine(first.demand, [code, ctx, la, dec, rows.map((r) => r.key)], () => rules.beamLine(rows, ctx, la, fmt));
    const read = (l: LineLayout) => withMissingForces(l, rows.flatMap((r) => r.demand.missing ?? []), Math.min(...rows.map((r) => r.demand.combos.length)), rows.flatMap((r) => r.demand.oblique ?? []));
    line.push(read(layout));
    linePreviews.set(`line:${g}`, (bars) => read(rules.beamLine(rows, ctx, bars, fmt)));
    const sortedRows = [...rows].sort((p, q) => (p.demand.line?.index ?? 0) - (q.demand.line?.index ?? 0));
    sortedRows.forEach((r, k) => { const sa = layout.spanAdopted[k]; if (sa) derived.set(r.key, sa); });
    rowFc.set(`line:${g}`, ctx.mat.fc);
    lineRedesigners.set(g, (o) => {
      const ds = sortedRows.map((r) => ({ ...r.demand, ...(o.b ? { b: o.b } : {}), ...(o.h ? { h: o.h } : {}) }));
      const props = ds.map((d) => rules.beamRow(d, withRedesign(beamCtx(d), o), undefined, fmt));
      const lay = withMissingForces(rules.beamLine(props, withRedesign(ctx, o), undefined, fmt), ds.flatMap((d) => d.missing ?? []), Math.min(...ds.map((d) => d.combos.length)), ds.flatMap((d) => d.oblique ?? []));
      const spans = ds.map((d, k) => withMissingForces(rules.beamRow(d, withRedesign(beamCtx(d), o), lay.spanAdopted[k], fmt), d.missing, d.combos.length, d.oblique));
      return { line: lay, spans, status: lineRowStatus(lay, spans) };
    });
  }
  const beam: BeamRow[] = [];
  for (const d of D.beams) {
    const ctx = beamCtx(d);
    const redesign: Redesign = (x: typeof d, o) => withMissingForces(rules.beamRow(x, withRedesign(ctx, o), undefined, fmt), x.missing, x.combos.length, x.oblique);
    if (code === 'cirsoc201-2025') redesign.rejectsShrink = (x: typeof d) => cirsocShrinkFailsDeflection(x, ctx.mat.fy, fmt);
    redesigners.set(d.key, redesign);
    rowFc.set(d.key, ctx.mat.fc);
    const own = adoptedNow[d.key] as BeamAdopted | undefined;
    const a = own ?? derived.get(d.key);
    const row = withSpanLineCheck(withMissingForces(cached(d, [code, ctx, a, dec], () => rules.beamRow(d, ctx, a, fmt)), d.missing, d.combos.length, d.oblique), !!own, derived.get(d.key));
    const lineAdopted = linesAdopted.has(d.line?.group ?? -1);
    beam.push(own ? row : { ...row, isAdopted: lineAdopted, proposed: derived.get(d.key) ?? row.proposed });
    yield step();
  }
  const below = new Map<number, ColumnRow>();
  const founded = feet.length > 0 && foundationSystem(data) !== null;
  const onFooting = new Set(founded ? feet.flatMap((f) => [f.column?.rowKey, f.carried?.column?.rowKey]).filter((k): k is string => !!k) : []);
  /** Outside the lateral system 103 asks for no capacity design (1.5.3.6), and chapter 18 for its own (§18.14). */
  const columnSeismic = (key: string) => (!seismic || lateralColumn(key) ? seismic : inpres ? undefined : { ...seismic, gravity: true as const });
  const columnCtxOf = (d: (typeof D.columns)[number], minMn: ReadonlyMap<string, number> = new Map(), capacity?: ReadonlyMap<string, ColumnActions103>) => ({ mat: { fc: fcOfElements(groupOf(d.key)?.members.elements), fy }, cover: coverOf('column', d.key), tieDia: dd.stirrupDiaMm, diameters: dd.longDiametersMm, ...ties, seismic: columnSeismic(d.key), ...coverTable, ...(capacity?.has(d.key) ? { capacity: capacity.get(d.key) } : {}), ...(minMn.has(d.key) ? { minMn: minMn.get(d.key) } : {}), ...(d.round && data.spiral ? { spiral: true as const } : {}), criteria: crit });
  const columnAt = (d: (typeof D.columns)[number], minMn: ReadonlyMap<string, number>, capacity?: ReadonlyMap<string, ColumnActions103>): ColumnRow => {
    const ctx = columnCtxOf(d, minMn, capacity);
    const a = adoptedNow[d.key] as ColumnAdopted | undefined;
    const g = Number(d.key.split(':')[1]);
    const prev = below.get(g);
    const stack: StackPlace = prev ? stackOver(prev, d) : onFooting.has(d.key) ? { fromBelow: true, onFooting: true } : {};
    const row = withMissingForces(withLapFit(cached(d, [code, ctx, a, dec, stack], () => rules.columnRow(d, ctx, a, fmt, stack)), code, fmt), d.missing, d.cases.length);
    rowFc.set(d.key, ctx.mat.fc);
    redesigners.set(d.key, ((x: typeof d, o?: RedesignWith) => withMissingForces(withLapFit(rules.columnRow(x, withRedesign(ctx, o), undefined, fmt, stack), code, fmt), x.missing, x.cases.length)) as Redesign);
    below.set(g, row);
    return row;
  };
  let column: ColumnRow[] = [];
  for (const d of D.columns) {
    if (!inpres) column.push(columnAt(d, new Map()));
    yield step();
  }
  const joint = { fc: (r: ColumnRow) => fcOfElements(groupOf(r.key)?.members.elements), beamFc: (b: BeamRow) => fcOfElements(groupOf(b.key)?.members.elements), fy, cover: (r: ColumnRow) => coverOf('column', r.key), beamCover: (b: BeamRow) => coverOf('beam', b.key), settings: capacitySettings(code), ...(e060 ? { clauses: E060_JOINT_CLAUSES, effectiveJoint: true } : {}) };
  const inPier = new Set(piers.flatMap((p) => p.columns.map((c) => c.key)));
  const shares103 = inpres && D.frameCases ? wallShares103(D.walls, D.frameCases, inPier) : undefined;
  const frame103 = inpres && capacityColumns103({
    ...(shares103 ? { walls: shares103 } : {}),
    settings: inpres, beams: beam, columns: D.columns.filter((d) => lateralColumn(d.key) && !inPier.has(d.key)), nodes: modelStore.nodes, beamCtx, columnCtx: (d, capacity) => columnCtxOf(d as (typeof D.columns)[number], new Map(), capacity), fmt,
    design: (capacity) => { below.clear(); return D.columns.map((d) => columnAt(d, new Map(), capacity)); },
  });
  if (frame103) column = frame103.rows;
  else if (seismic && special) column = strongColumns(column, beam, modelStore.nodes, joint, (minMn) => { below.clear(); return D.columns.map((d) => columnAt(d, minMn)); });
  const ribsOf = new Map<number, RibRow[]>();
  for (const d of D.ribs ?? []) {
    const g = groupsById.get(d.slab);
    const sd = D.slabs.find((x) => Number(x.key.split(':')[1]) === d.slab);
    const ctx = { fc: fcOfShells(g?.members.quads ?? [], g?.members.plates ?? []), fy, cover: dd.covers.slab, diameters: dd.longDiametersMm, meshDiameters: slabBars, stirrupDia: dd.stirrupDiaMm,
      ...(d.way === 0 ? { topping: { m: sd ? Math.max(0, ...SLAB_FACES.map((f) => Math.abs(sd.m[f].value))) : 0 } } : {}),
      ...(d.way === 0 && headDepth(g) ? { heads: { h: headDepth(g)!, m: sd ? Math.max(sd.m.topX.value, sd.m.topY.value, 0) : 0 } } : {}) };
    const row = ribRow(d, ctx, adoptedNow[d.key] as unknown as RibAdopted | undefined, fmt, code);
    ribsOf.set(d.slab, [...(ribsOf.get(d.slab) ?? []), row]);
  }
  slab.forEach((r, i) => { const ribs = ribsOf.get(Number(r.key.split(':')[1])); if (ribs) slab[i] = withRibs(r, ribs); });
  const planOf = (g: LevelGeometry) => {
    const rows = atFloorHeight(slab.filter((r) => (r.level ?? '') === g.level));
    const fcs = rows.flatMap((r) => { const fc = rowFc.get(r.key); return fc === undefined ? [] : [fc]; });
    const ctx = { mat: { fc: fcs.length ? Math.min(...fcs) : fcOfShells([], []), fy }, cover: dd.covers.slab, diameters: slabBars, bent: data.slabBentBars === true, columnInset: dd.covers.column + dd.stirrupDiaMm / 1000 + Math.max(0, ...dd.longDiametersMm.filter((x) => x <= 16)) / 2000, criteria: crit };
    return slabPlan(g.level, rows, g, ctx, rules.slabPlan);
  };
  let slabPlans = D.levels.map(planOf).filter((p) => p.panels.length);
  const spanned = new Set<string>();
  slab.forEach((r, i) => {
    const k = slabPlans.find((p) => p.level === (r.level ?? ''))?.cantilevers.find((x) => x.panel === r.name);
    if (!k) return;
    const d = D.slabs.find((x) => x.key === r.key)!;
    const g = groupOf(d.key);
    const ctx = { mat: { fc: fcOfShells(g?.members.quads ?? [], g?.members.plates ?? []), fy }, cover: dd.covers.slab, diameters: slabBars, ...slabBase, ...defl, span: { kind: 'cantilever' as const, dir: k.dir, length: k.length }, criteria: crit };
    const a = adoptedNow[d.key] as SlabAdopted | undefined;
    redesigners.set(d.key, ((x: typeof d, o?: RedesignWith) => withMissingForces(rules.slabRow(x, withRedesign(ctx, o), undefined, fmt), x.missing, x.combos?.length ?? 1)) as Redesign);
    rowFc.set(d.key, ctx.mat.fc);
    slab[i] = withMissingForces(cached(d, [code, ctx, a, dec], () => rules.slabRow(d, ctx, a, fmt)), d.missing, d.combos?.length ?? 1);
    spanned.add(r.level ?? '');
  });
  if (spanned.size) slabPlans = D.levels.map((g) => (spanned.has(g.level) ? planOf(g) : slabPlans.find((p) => p.level === g.level))).filter((p): p is LevelPlan => !!p && p.panels.length > 0);
  slab.forEach((r, i) => {
    if (!r.demand.openings?.length) return;
    const plan = slabPlans.find((p) => p.level === (r.level ?? ''));
    const ld = (dia: number, top: boolean) => { const a = plan?.anchorage.find((x) => x.dia === dia); return (top ? a?.ldTop : a?.ld) ?? 0.6; };
    slab[i] = { ...r, openingBars: slabOpeningBars(r, code, ld) };
  });
  const wall: WallRow[] = [];
  const wallStack = wallStacks(D.walls);
  const wallHeight = wallHeights(D.walls, wallStack);
  const wallPlace = e060 ? wallPlaces(D.walls, (w) => plasticHeight(w.length, w.combos), wallStack) : undefined;
  const wall103 = inpres ? wallPlaces103(D.walls, D.columns.flatMap((d) => (d.plan ? [d.plan.z] : [])), D.frameCases, shares103) : undefined;
  const lintelRows = new Map<string, LintelRow>();
  const lintelRow = (l: LintelDemand, level: string | undefined): LintelRow => {
    const has = lintelRows.get(l.key);
    if (has) return has;
    const d = lintelBeamDemand(l, level), ctx = beamCtx(d), own = adoptedNow[l.key] as BeamAdopted | undefined;
    const made = inpres ? lintelRow103(l, level, { settings: inpres, ctx, cases: D.frameCases, adopted: own, fmt, design: (x, c, a) => rules.beamRow(x, c, a, fmt) }) : (() => {
      const row = rules.beamRow(d, ctx, own, fmt), coupling = couplingLines(row, { code, seismic: !!seismic, fc: ctx.mat.fc, fy, cover: ctx.cover, diameters: dd.longDiametersMm });
      return { ...row, verifications: [...row.verifications, ...coupling.lines], ...(coupling.diagonal ? { diagonal: coupling.diagonal } : {}), status: coupling.lines.some((x) => !x.ok) ? 'fail' as const : row.status };
    })();
    lintelRows.set(l.key, made);
    return made;
  };
  let coupled103: ReadonlyMap<string, CoupledPlace103> = new Map();
  const wallDone = new Map<string, WallRow>();
  const wallCtxOf = (d: (typeof D.walls)[number]) => {
    const g = groupOf(d.key);
    const stack = wallStack.get(d.key);
    const belowSpecial = !!stack?.below && wallDone.get(stack.below)?.seismic?.special === true;
    return { mat: { fc: fcOfShells(g?.members.quads ?? [], g?.members.plates ?? []), fy }, cover: dd.covers.wall, barDia: dd.wallBarDiaMm, meshDiameters: dd.wallDiametersMm, diameters: dd.longDiametersMm, criteria: crit, wallHeight: wallHeight.get(d.key) ?? d.height, ...ties, ...(seismic ? { seismic } : {}), ...(seismic && wallPlace?.has(d.key) ? { place: wallPlace.get(d.key)! } : {}), ...(wall103?.has(d.key) ? { wall103: { ...placed103(wall103.get(d.key)!, d.key, wallDone), ...(coupled103.has(d.key) ? { coupled: coupled103.get(d.key)! } : {}) } } : {}), ...(belowSpecial ? { belowSpecial } : {}) };
  };
  const pierHooks: PierHooks = {
    fmt, fy, diameters: dd.longDiametersMm,
    wallCtx: wallCtxOf, wallAdopted: (k) => adoptedNow[k] as WallAdopted | undefined,
    wallRow: (d, c, a) => withMissingForces(cached(d, [code, c, a, dec], () => rules.wallRow(d, c, a, fmt)), d.missing, d.combos.length),
    columnCtx: (d) => (inpres ? { ...columnCtxOf(d), seismic: undefined } : columnCtxOf(d)), ...(D.frameCases ? { cases: D.frameCases } : {}), columnAdopted: (k) => adoptedNow[k] as ColumnAdopted | undefined,
    columnRow: (d, c, a, st) => withLapFit(rules.columnRow(d, c, a, fmt, st), code, fmt),
    below: (d) => { const i = D.columns.indexOf(d), prev = D.columns[i - 1]; return prev && prev.key.split(':')[1] === d.key.split(':')[1] ? column.find((r) => r.key === prev.key) : undefined; },
  };
  const pierOf = new Map(piers.flatMap((p) => p.walls.map((w) => [w.key, p] as const)));
  const pierDone = new Map<string, PierDesign>();
  if (wall103 && D.frameCases) coupled103 = settleCoupled103({
    walls: D.walls, cases: D.frameCases, places: wall103, skip: (k) => pierOf.has(k),
    over: (k) => { const l = D.walls.flatMap((w) => w.lintels ?? []).find((x) => x.key === k)!, row = lintelRow(l, D.walls.find((w) => w.lintels?.includes(l))?.level); return lintelOverstrength103(l, row, { settings: inpres!, ctx: beamCtx(row.demand) }); },
    design: (d, now) => { coupled103 = now; const ctx = wallCtxOf(d); return { row: rules.wallRow(d, ctx, adoptedNow[d.key] as WallAdopted | undefined, fmt), cover: ctx.cover, mat: ctx.mat }; },
  });
  for (const d of [...D.walls].sort((p, q) => (p.z ?? 0) - (q.z ?? 0))) {
    const pier = pierOf.get(d.key);
    if (pier) {
      if (!pierDone.has(pier.key)) {
        const design = designPierAt(pier, D.walls, D.columns, pierHooks);
        pierDone.set(pier.key, design);
        for (const leg of design.legs) {
          const stack = wallStack.get(leg.key);
          const placed = legOfPier(stack ? { ...leg, stack } : leg, design, fmt);
          const legCtx = { ...wallCtxOf(leg.demand), pier: {} };
          redesigners.set(leg.key, ((x: typeof d, o?: RedesignWith) => withMissingForces(rules.wallRow(x, withRedesign(legCtx, o), undefined, fmt), x.missing, x.combos.length)) as Redesign);
          rowFc.set(leg.key, legCtx.mat.fc);
          wallDone.set(leg.key, placed);
          wall.push(placed);
        }
      }
      yield step();
      continue;
    }
    const ctx = wallCtxOf(d);
    const stack = wallStack.get(d.key);
    const a = adoptedNow[d.key] as WallAdopted | undefined;
    redesigners.set(d.key, ((x: typeof d, o?: RedesignWith) => withMissingForces(rules.wallRow(x, withRedesign(ctx, o), undefined, fmt), x.missing, x.combos.length)) as Redesign);
    rowFc.set(d.key, ctx.mat.fc);
    const row = withMissingForces(cached(d, [code, ctx, a, dec], () => rules.wallRow(d, ctx, a, fmt)), d.missing, d.combos.length);
    const placed = stack ? { ...row, stack } : row;
    wallDone.set(d.key, placed);
    wall.push(placed);
    yield step();
  }
  const onFootingWalls = new Set(founded ? feet.flatMap((f) => f.pier?.walls ?? []) : []);
  wall.forEach((r, i) => { if (onFootingWalls.has(r.key)) wall[i] = { ...r, onFooting: true }; });
  if (inpres) {
    wall.splice(0, wall.length, ...withWallLaps103(wall, inpres, (r) => wallCtxOf(r.demand).mat, fmt));
    for (const p of pierDone.values()) p.legs = p.legs.map((l) => wall.find((r) => r.key === l.key) ?? l);
  }
  if (pierDone.size) {
    column = withPierColumns(D.columns, column, pierDone, pierHooks, (d, before) => { below.set(Number(d.key.split(':')[1]), before); return columnAt(d, new Map(), frame103 ? frame103.joint.actions : undefined); });
    for (const r of column) if (r.pier) redesigners.delete(r.key);
    feet = withPierFeet(feet, pierDone, (d) => wallCtxOf(d).mat.fc, dd.covers.wall, fy, code === 'aci318-19' ? 'aci318-19' : undefined);
  }
  feet = withWallFeet(feet, wall);
  if (inpres) {
    const wallsAt = (d: FootingDemand) => wall.filter((r) => d.pier!.walls.includes(r.key));
    feet = capacityFeet103(feet, inpres, (d) => { const own = d.pier ? undefined : column.find((r) => r.key === d.column?.rowKey); return d.pier ? wallBase103(wallsAt(d), inpres) : own && frame103 ? columnBase103(own, frame103.joint) : null; });
  }
  wall.forEach((r, i) => { wall[i] = withWallJoint(r, wall, code, fmt); });
  wall.forEach((r, i) => {
    if (!r.demand.openings?.length && !r.demand.lintels?.length) return;
    const lintels = (r.demand.lintels ?? []).map((l) => {
      const row = lintelRow(l, r.level);
      return (l.depthElements ?? 2) < 2 ? { ...row, verifications: [...row.verifications, checkLine(LINTEL_MESH_CHECK, false, { clause: '', demand: String(l.depthElements ?? 0), capacity: '≥ 2' })], status: 'fail' as const } : row;
    });
    wall[i] = withHeld({ ...r, ...(r.demand.openings?.length ? { openingBars: openingBars(code, r.req.curtains, dd.longDiametersMm, r.hLap) } : {}), ...(lintels.length ? { lintels } : {}) }, lintels, 'rcSheets.v.lintel');
  });
  const punching: PunchingRow[] = [];
  const slabStrength = new Map<(typeof D.punching)[number]['slab'], number>();
  const slabHoles = D.punching.length ? slabOutlines() : [];
  for (const d of D.punching) {
    let fc = slabStrength.get(d.slab);
    if (fc === undefined) {
      const strengths = new Set(d.slab.map(({ kind, id }) => {
        const shell = kind === 'quad' ? modelStore.quads.get(id) : modelStore.plates.get(id);
        return sheetStrength(sheetCode(), shell && modelStore.materials.get(shell.materialId));
      }));
      const strength = strengths.values().next().value;
      fc = strengths.size === 1 && strength !== undefined && Number.isFinite(strength) && strength > 0 ? strength : NaN;
      slabStrength.set(d.slab, fc);
    }
    const plan = slabPlans.find((p) => p.level === (d.level ?? ''));
    const at = (dir: 'x' | 'y') => plan?.integrity.find((k) => k.dir === dir && Math.hypot(k.x - d.joint.at.x, k.y - d.joint.at.y) < 0.05);
    const ix = at('x'), iy = at('y');
    const ctx = { fc, fy, cover: dd.covers.slab, topBarDia: topBarAt(slab, d.level, slabBars), ...(ix && iy ? { integrity: { x: ix.bars, y: iy.bars, required: ix.required, dia: Math.max(ix.dia, iy.dia) } } : {}) };
    redesigners.set(d.key, ((x: typeof d, o?: RedesignWith) => rules.punchingRow(x, o?.fc ? { ...ctx, fc: o.fc } : ctx, fmt)) as Redesign);
    rowFc.set(d.key, ctx.fc);
    const jz = modelStore.nodes.get(d.joint.nodeId)?.z ?? 0;
    const holes = slabHoles.filter((o) => Math.abs(o.z - jz) < 1e-3).flatMap((o) => o.holes ?? []);
    punching.push(withPunchingOpenings(cached(d, [code, ctx, dec], () => rules.punchingRow(d, ctx, fmt)), code, holes));
    yield step();
  }
  const sort = <T extends { level?: string; name: string }>(rows: T[]) => rows.sort((a, b) => (a.level ?? '').localeCompare(b.level ?? '', undefined, { numeric: true }) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  const layout = function* (system: FoundationSystem, own: boolean, index: number): Generator<SheetProgress, FootingRow[]> {
    const base = done;
    const redo = (k: string, f: unknown) => { if (own) redesigners.set(k, f as Redesign); };
    const it = foundationRowsSteps(feet, {
      rules, adopted: adoptedNow, sizing: footingSizing(data), columns: column, fmt, redo,
      system, solutions: solutionsOf(data.footingSetup), matShare: crit.footingMatShare, ...(dd.foundingElevation !== undefined ? { founding: dd.foundingElevation } : {}),
    });
    let rows: FootingRow[];
    for (;;) {
      const r = it.next();
      if (r.done) { rows = r.value; break; }
      const s = r.value;
      done = base + Math.min(feet.length - 1, s.levelling ? feet.length - 1 : Math.round(feet.length * s.footing / Math.max(1, s.footings)));
      yield { phase: 'foundations', done, total, layout: { system, index, count: Math.max(1, toDesign.length), footing: s.footing, footings: s.footings, levelling: s.levelling, ...(s.grouping ? { grouping: true as const } : {}) } };
    }
    done = base + feet.length;
    yield { phase: 'foundations', done, total, layout: { system, index, count: Math.max(1, toDesign.length), footing: feet.length, footings: feet.length, levelling: false } };
    const straps = designFootingStraps(rows, {
      rules, fmt, baseOf: (k) => D.beams.find((b) => b.key === k), adoptedOf: (g) => adoptedNow[`line:${g}`],
      ctxOf: (base, r) => (base ? beamCtx(base) : { mat: { fc: footingContext(r.demand, footingSizing(data), column).fc, fy }, cover: dd.covers.footing, stirrupDia: dd.stirrupDiaMm, diameters: dd.longDiametersMm, ...ties, torsion: data.torsion, ...coverTable, ...defl, criteria: crit }),
    });
    rows = rows.map((r) => withStrapBeams(r, straps, (s) => strapKeyOf(r, s)));
    if (own) for (const sd of straps.values()) {
      if (sd.group === undefined) continue;
      const g = sd.group;
      linePreviews.delete(`line:${g}`);
      const li = line.findIndex((l) => l.key === `line:${g}`);
      if (li >= 0) line[li] = sd.line;
      const bi = beam.findIndex((b) => b.key === sd.beam.key);
      if (bi >= 0) beam[bi] = { ...sd.beam, isAdopted: !!adoptedNow[`line:${g}`] };
      lineRedesigners.set(g, (o) => { const r = sd.redo(o.b ?? sd.b, o.h ?? sd.h, o.fc); return { line: r.line, spans: [r.beam], status: lineRowStatus(r.line, [r.beam]) }; });
    }
    return sort(withOverlaps(rows));
  };
  const chosen = chosenSystem;
  const footing = chosen ? yield* layout(chosen, true, 1) : [];
  if (chosen) layoutMemo.set(layoutKey(chosen), footing);
  const others = new Map<FoundationSystem, FootingRow[]>();
  for (const sys of layoutsToDesign) {
    if (sys === chosen) continue;
    const hit = layoutMemo.get(layoutKey(sys));
    const rows = hit ?? (yield* layout(sys, false, others.size + (chosen ? 2 : 1)));
    if (!hit) layoutMemo.set(layoutKey(sys), rows);
    others.set(sys, rows);
  }
  for (const sys of FOUNDATION_SYSTEMS) if (feet.length && sys !== chosen && !others.has(sys)) { const hit = layoutMemo.get(layoutKey(sys)); if (hit) others.set(sys, hit); }
  const footingLayouts = FOUNDATION_SYSTEMS.flatMap((sys) => { const rows = sys === chosen ? footing : others.get(sys); return rows ? [{ system: sys, rows }] : []; });
  const framed = column.filter((r) => !r.pier);
  const jointsOf = frame103 ? (rows: ColumnRow[]) => jointChecks103(rows.filter((r) => !r.pier), frame103.joint, fmt) : seismic && special ? (rows: ColumnRow[], beams: BeamRow[]) => jointChecks(rows, beams, modelStore.nodes, fmt, joint) : null;
  const checked = jointsOf?.(framed, beam) ?? framed;
  const checkedBy = new Map(checked.map((x) => [x.key, x]));
  const columnsFinal = column.map((r) => (r.pier ? r : checkedBy.get(r.key) ?? r));
  if (jointsOf) for (const r of checked) jointAwareRedesign(redesigners, r, checked, beam, jointsOf);
  const stair = sheetStairs({ code, fmt, adopted: adoptedNow, diameters: slabBars, cover: dd.covers.slab, fy, fcOf: (q) => fcOfShells(q, []), levelAt: storeyBelowNamer(), quads: concreteQuads() });
  const covered = [...beam, ...columnsFinal, ...slab, ...wall, ...wall.flatMap((r) => r.lintels ?? [])].map(r => ({ key: r.key, members: r.demand.memberKeys ?? [] }))
    .concat(stair.flatMap((r) => (r.demand.group !== undefined ? [{ key: `stair:${r.demand.group}`, members: r.demand.quads.map((q) => `q${q}`) }] : [])));
  const left = leftOut(code, covered, columnsFinal.map(r => {
    const loaded = r.demand.cases.filter(c => (c.tu ?? 0) > 0);
    return { name: r.name, level: r.level, b: r.b, h: r.h, round: r.demand.round, fc: fcOfElements(groupOf(r.key)?.members.elements),
      tu: Math.max(0, ...loaded.map(c => c.tu!)), axialMin: Math.min(...loaded.map(c => c.axialRange?.min ?? -Infinity)) };
  }));
  const apart = rules.piers ? [] : allPiers;
  const levels = levelsUp([...beam, ...columnsFinal, ...slab, ...wall, ...punching, ...stair].map((r) => r.level));
  return { stair: sort(stair), beam: sort(beam), line: sort(line), column: sort(withApart(columnsFinal, apart)), slab: sort(slab), slabPlan: slabPlans.sort((a, b) => a.level.localeCompare(b.level, undefined, { numeric: true })), wall: sort(withApart(wall, apart)), punching: sort(punching), levels, mid: midOf(levels), footing, footingLayouts: footingLayouts.map((l) => ({ ...l, summary: layoutSummary(l.rows, code) })), foundation: chosen, code: codeName, basis, combos: sets.length, left };
}

export function leftOut(code: SheetCode, covered: Parameters<typeof sheetsLeftOut>[0]['covered'], columns: Parameters<typeof sheetsLeftOut>[0]['columns']): LeftOut[] {
  const namer = storeyNamer();
  const inGroups = { elements: new Set<number>(), quads: new Set<number>(), plates: new Set<number>() };
  const groups = physicalGroups().map((g) => {
    for (const id of g.members.elements ?? []) inGroups.elements.add(id);
    for (const id of g.members.quads ?? []) inGroups.quads.add(id);
    for (const id of g.members.plates ?? []) inGroups.plates.add(id);
    const elements = (g.members.elements ?? []).filter(id => inConcrete(modelStore.elements.get(id)?.materialId));
    const quads = (g.members.quads ?? []).filter(id => inConcrete(modelStore.quads.get(id)?.materialId));
    const plates = (g.members.plates ?? []).filter(id => inConcrete(modelStore.plates.get(id)?.materialId));
    return {
      id: g.id, name: g.name, kind: g.physical.kind, level: levelName(g.physical.levelFrom, namer), route: routeOf(g.physical.kind, g.physical.typology),
      elements: elements.length, shells: quads.length + plates.length,
      otherShape: elements.map((id) => modelStore.sections.get(modelStore.elements.get(id)!.sectionId)).some((s) => !!s?.h && (g.physical.kind === 'column' ? !!s.b && !isRectangle(s) && !isRound(s) : !!s.b && !beamRectangle(s))),
      memberKeys: [...elements.map(id => `e${id}`), ...quads.map(id => `q${id}`), ...plates.map(id => `p${id}`)],
      noFc: [...(g.members.elements ?? []).map((id) => modelStore.elements.get(id)?.materialId), ...(g.members.quads ?? []).map((id) => modelStore.quads.get(id)?.materialId), ...(g.members.plates ?? []).map((id) => modelStore.plates.get(id)?.materialId)]
        .some((m) => m !== undefined && inConcrete(m) && concreteFc(modelStore.materials.get(m) as never) === undefined),
    };
  });
  for (const g of modelStore.model.groups.values()) if (g.kind === BRIDGE_GROUP_KIND) for (const id of g.members.elements ?? []) inGroups.elements.add(id);
  const looseElements = [...modelStore.elements.values()].filter((e) => !inGroups.elements.has(e.id) && e.slabRib === undefined && inConcrete(e.materialId)).length;
  const looseShells = [...modelStore.quads.values()].filter((q) => !inGroups.quads.has(q.id) && inConcrete(q.materialId)).length
    + [...modelStore.plates.values()].filter((p) => !inGroups.plates.has(p.id) && inConcrete(p.materialId)).length;
  return sheetsLeftOut({ groups, looseElements, looseShells, covered, code, columns, defaultFc: DEFAULT_FC });
}


/**
 * A column redesigned for its resize hint is checked for the shear of the joint at its top too, the
 * members framing into it as they are. The strong-column rule stays with the column's own Mn: the
 * joint's share of it falls to the columns above as well, which the hint does not resize.
 */
function jointAwareRedesign(redesigners: Map<string, Redesign>, r: ColumnRow, columns: readonly ColumnRow[], beams: readonly BeamRow[], check: (rows: ColumnRow[], beams: BeamRow[]) => ColumnRow[]): void {
  const own = redesigners.get(r.key), top = r.demand.nodes?.top;
  if (!own || top === undefined) return;
  const near = columns.filter((x) => x.demand.nodes?.top === top || x.demand.nodes?.bottom === top);
  const framing = beams.filter((b) => b.demand.line?.startNode === top || b.demand.line?.endNode === top);
  redesigners.set(r.key, ((x: never, o?: RedesignWith) => {
    const row = own(x, o) as ColumnRow;
    const joint = check(near.map((c) => (c.key === r.key ? row : c)), framing).find((c) => c.key === r.key)?.verifications.find((v) => v.label === 'seisDes.issue.jointUnassessed' || v.label === 'rcSheets.v.seisJoint');
    return joint ? { ...row, verifications: [...row.verifications, joint], ...(joint.ok ? {} : { status: 'fail' as const, checks: { ...row.checks, ok: false } }) } : row;
  }) as Redesign);
}

export const familyRows = (rows: SheetRows, f: SheetFamily): SheetRow[] => rows[f];

export async function downloadRcSheets(rows: SheetRows, tr: (k: string) => string): Promise<void> {
  const from = sheetsStateFingerprint();
  const { exportToExcel } = await import('../export/excel');
  const { sheetsWorkbook } = await import('./rc-sheets-workbook');
  const { recordSheetsExport } = await import('./rc-sheets-exports');
  const name = (modelStore.model.name || 'stabileo').replace(/[^\w.-]+/g, '-');
  const filename = `${name}-${tr('rcSheets.fileName')}.xlsx`;
  if (!(await exportToExcel({ filename, onlyExtras: true, extraSheets: sheetsWorkbook(rows, tr), provenance: false }))) return;
  recordSheetsExport('rcWorkbook', filename, SHEET_FAMILIES.filter((f) => rows[f].length).map((f) => tr(`rcSheets.family.${f}`)).join(', '), undefined, from);
}
