/**
 * The PRO example catalogue.
 *
 * ── What an entry says ─────────────────────────────────────────────
 *
 * Every example is a structure chosen to teach one thing, so a card says what it is, what it is
 * for, and what to look at once it is solved. Its texts are keyed by its id (`ex.<id>`,
 * `.desc`, `.purpose`, `.look`), in es, en and pt.
 *
 * The groups run from what most projects are to what stresses the app, the concrete buildings
 * first, and each group in the order it is listed: from the simplest structure to the one with the
 * most in it, a house before a building with its lift and stair.
 *
 * ── Measured, not declared ─────────────────────────────────────────
 *
 * `stats` are the sizes printed on the card, so a reader can tell a 20-member frame from a
 * 3 400-member tower before waiting for it. A test loads every example and holds them to the
 * model it loads; the heavy-model warning is taken from them.
 *
 * ── What loading does ──────────────────────────────────────────────
 *
 * The model is loaded (a fixture, or model code), its own corrections are applied
 * (`pro-example-fixes.ts`), a building's loads and combinations are written by the load generator
 * from the settings it brings (`store/saved-loads.ts`), the cases with no load are dropped, the
 * self-weight is stated as the example asks, and the combinations are built as the example asks:
 * CIRSOC 101-2025's strength combinations over the loaded cases, with wind and earthquake in both
 * senses unless the cases already carry their sign, or the example's own.
 */

import { unifiedPlates } from '../features';
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { LATERAL_CASES } from '../engine/detailing/service-reaction';
import { t } from '../i18n';
import { windCaseReversible } from '../store/wind-reversal';
import { generateCombinations } from '../codes/cirsoc101/combinations';
import { initSolver } from '../engine/wasm-solver';
import { EngineUnavailableError } from '../engine/engine-unavailable';
import { withOrigin } from '../codes/families';
import { CIRSOC101_BASIS } from '../codes/families/cirsoc';
import { expandCombinations, modelCombinationCases, presentSymbols } from '../engine/loads/combination-cases';
import { addGeneratedCombinations } from '../store/generated-combinations';
import { stageCodeFile, GENERATED_BUILDING_FILES, PUBLISHED_CODE_FILES } from '../templates/examples';
import { getFixture } from '../templates/fixture-index';
import { EngineMessageError, msg } from '../codes/message';
import { flushSync, tick } from 'svelte';
import { PRO_EXAMPLE_FIXES, declareSteelGrades, declareSteelJoints } from './pro-example-fixes';
import { applyLibrarySizes } from '../pro/library/sizes';
import { localiseExampleNames } from './example-names';
import { sheetPlacement } from '../store/sheet-placement';
import { designData } from '../store/design-data';
import { generateExampleLoads, withExampleProgress } from '../store/example-load-progress';
import { openedExample } from '../store/opened-example.svelte';
import { mirrorBombonera, type BomboneraFixture } from './bombonera';
import { openOptions, type OpenLoads } from '../pro/library/open-options';
import { essentialRegulations } from '../pro/library/load-levels';
import { regulationsStore } from '../store/regulations.svelte';

export type ExampleGroup =
  | 'firstSteps' | 'buildings' | 'rcBuildings' | 'steelBuildings' | 'cad' | 'industrial' | 'towers' | 'longspan' | 'foundations' | 'shells' | 'showcase';

/** The order the groups are shown in: from what most projects are to the models that stress the app. */
export const PRO_EXAMPLE_GROUP_ORDER: readonly ExampleGroup[] =
  [...(unifiedPlates() ? ['rcBuildings', 'steelBuildings', 'buildings'] as const : ['firstSteps', 'buildings'] as const), 'cad', 'industrial', 'towers', 'longspan', 'foundations', 'shells', 'showcase'];

/**
 * The self-weight an example gets: every member and shell, none (a model whose dead load already
 * holds it), or its shells only (a slab whose ribs overlap it).
 */
export type ExampleSelfWeight = 'all' | 'none' | 'shells';

/**
 * Its combinations: the regulation's with wind and earthquake in both senses, the regulation's
 * with the cases as signed (a model that already has +X and −X), or its own.
 */
export type ExampleCombinations = 'regulation' | 'regulationAsSigned' | 'own';

/** Its loads: as the model brings them, or written by the load generator from its saved settings, with their combinations. */
export type ExampleLoads = 'model' | 'generator';

export interface ProExample {
  id: string;
  source: 'fixture' | 'code' | 'recipe';
  codeFile?: () => Promise<{ default: string }>;
  group: ExampleGroup;
  nameKey: string;
  descKey: string;
  purposeKey: string;
  lookKey: string;
  groupKey: string;
  tags: string[];
  /** `plates`: physical plates the analysis meshes, not counted in `shells`. */
  stats: { nodes: number; members: number; shells?: number; plates?: number };
  selfWeight: ExampleSelfWeight;
  combinations: ExampleCombinations;
  loads: ExampleLoads;
  load: () => Promise<boolean>;
  /** Kept loadable (tests and links reach it by id) but left out of the gallery and the start card. */
  hidden?: boolean;
  /** Opens with its loads not drawn: thousands of arrows and labels slow the viewport down. */
  loadsHidden?: boolean;
  contents?: true;
}

/** One heading with its cards, ready to render. */
export interface ProExampleGroup {
  group: ExampleGroup;
  title: string;
  examples: ProExample[];
}

const GROUP_KEYS: Record<ExampleGroup, string> = {
  firstSteps: 'pro.examples.groupFirstSteps',
  buildings: 'pro.examples.groupBuildings',
  rcBuildings: 'pro.examples.groupRcBuildings',
  steelBuildings: 'pro.examples.groupSteelBuildings',
  cad: 'pro.examples.groupCad',
  industrial: 'pro.examples.groupSheds',
  towers: 'pro.examples.groupTowers',
  longspan: 'pro.examples.groupLongSpan',
  foundations: 'pro.examples.groupFoundations',
  shells: 'pro.examples.groupShells',
  showcase: 'pro.examples.groupShowcase',
};

/** Cases that carry nothing, dropped so no combination is built over an empty action. */
function dropEmptyCases(keep: number | undefined): void {
  const defined = [...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad' || g.kind === 'curveLoad').map((g) => (g.data as { caseId?: number } | undefined)?.caseId);
  const loaded = new Set([...modelStore.loads.map((l) => (l.data as { caseId?: number }).caseId ?? 1), ...defined]);
  const before = new Map(modelStore.combinations.map((c) => [c.id, c.factors.length]));
  for (const c of [...modelStore.model.loadCases]) if (!loaded.has(c.id) && c.id !== keep) modelStore.removeLoadCase(c.id);
  // A combination that lost a term to a dropped case is named from what it now adds up: the
  // offshore platform's own "U2: 1.2D + 1.6L" otherwise listed an L it no longer had.
  const typeOf = new Map(modelStore.model.loadCases.map((c) => [c.id, c.type || c.name]));
  for (const c of [...modelStore.combinations]) {
    if (!c.factors.length) { modelStore.removeCombination(c.id); continue; }
    if (before.get(c.id) === c.factors.length) continue;
    const label = c.name.includes(':') ? c.name.slice(0, c.name.indexOf(':')) : c.name;
    const terms = c.factors.map((f) => `${+f.factor.toFixed(3)}${typeOf.get(f.caseId) ?? '?'}`).join(' + ');
    modelStore.updateCombination(c.id, { name: `${label}: ${terms}` });
  }
}

/** The gravity cases shown and the wind and earthquake ones hidden, each a case to show from the list: drawn together, a building's every direction and sense crowd every member. */
function showGravityCases(): void {
  const cases = modelStore.model.loadCases;
  uiStore.visibleLoadCases3D = cases.some((c) => LATERAL_CASES.has(c.type)) ? cases.filter((c) => !LATERAL_CASES.has(c.type)).map((c) => c.id) : null;
}

function stateSelfWeight(rule: ExampleSelfWeight, deadCase: number | undefined): void {
  if (rule === 'none' || deadCase === undefined) { modelStore.adoptAnalysis({ selfWeight: [] }); return; }
  const gravity = { caseId: deadCase, direction: 'Z' as const, factor: -1 };
  if (rule === 'all') { modelStore.adoptAnalysis({ selfWeight: [gravity] }); return; }
  const quads = [...modelStore.quads.keys()], plates = [...modelStore.plates.keys()];
  const groupId = modelStore.addGroup(t('pro.examples.slabWeightGroup'), 'custom', { elements: [], quads, plates } as never);
  modelStore.adoptAnalysis({ selfWeight: [{ ...gravity, groupId }] });
}

function regulationCombinations(bothSenses: boolean): void {
  const cases = modelCombinationCases(modelStore.model);
  if (!cases.some((c) => (c.type || '').toUpperCase() === 'D')) return;
  // Written by the CIRSOC 101 module, and saying so (`withOrigin`), as the generator's are.
  const specs = generateCombinations({ present: presentSymbols(cases) }).map((c) => withOrigin(c, CIRSOC101_BASIS));
  // Wind reversed only where that is exact: an example's roof-suction case is not.
  const expanded = expandCombinations(specs, cases, {
    bothSenses: { W: bothSenses, E: bothSenses },
    reversible: (caseId) => windCaseReversible(modelStore.model, caseId),
  });
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  let n = 0;
  addGeneratedCombinations(expanded, () => `U${++n}: `);
}

async function loadExampleModel(ex: ProExample, beforeLoads?: () => Promise<void>, stage = stageExample, opened = ex.id): Promise<void> {
  const loads = openOptions.take();
  const superseded = () => new EngineMessageError(msg('pro.examples.loadSuperseded', { example: msg(ex.nameKey) }));
  modelStore.settlePending('read');
  const found = modelStamp();
  // The regulation's combinations come from the engine: an example opened while it is still
  // loading waits for it rather than fail.
  try { await initSolver(); } catch { throw new EngineUnavailableError("the example's combinations"); }
  if (modelStamp() !== found) throw superseded();
  const install = await stage(ex, loads);
  if (modelStamp() !== found) throw superseded();
  const previous = modelStore.snapshot();
  const rollback = (err: unknown): never => { modelStore.batch(() => modelStore.restore(previous)); throw err; };
  let installed = '';
  try {
    const installing = install();
    flushSync();
    installed = modelStamp();
    await installing;
  } catch (err) { if (installed && modelStamp() !== installed) throw superseded(); rollback(err); }
  if (modelStamp() !== installed) throw superseded();
  const generate = ex.loads === 'generator' && loads !== 'none' ? generateExampleLoads : undefined;
  if (generate) {
    await tick();
    if (modelStamp() !== installed) throw superseded();
    try { await beforeLoads?.(); } catch (err) { if (modelStamp() !== installed) throw superseded(); rollback(err); }
    if (modelStamp() !== installed) throw superseded();
  }
  try { finishExample(ex, generate, loads); } catch (err) { rollback(err); }
  openedExample.set(opened);
}

const modelStamp = () => `${modelStore.loadEpoch}:${modelStore.modelVersion}`;

async function stageExample(ex: ProExample, loads: OpenLoads = 'full'): Promise<() => void | Promise<void>> {
  if (ex.source === 'recipe') return (await import('../pro/library/install')).stageRecipe(ex.id, loads !== 'none');
  if (ex.source === 'code') return stageCodeFile(ex.id, ex.codeFile ?? PUBLISHED_CODE_FILES[ex.id as keyof typeof PUBLISHED_CODE_FILES]);
  const fetched = await getFixture(ex.id)?.();
  return async () => { await modelStore.loadExample(ex.id, undefined, { fetched }); };
}

function finishExample(ex: ProExample, generate: typeof generateExampleLoads | undefined, loads: OpenLoads = 'full'): void {
  if (generate && loads === 'essential' && modelStore.model.regulations) {
    modelStore.model.regulations = essentialRegulations(modelStore.model.regulations, { wind: regulationsStore.bound('wind'), seismic: regulationsStore.bound('seismic') });
  }
  modelStore.batch(() => {
    PRO_EXAMPLE_FIXES[ex.id]?.();
    if (sheetPlacement && designData().placement) sheetPlacement.applyPlacement();
    declareSteelGrades();
    declareSteelJoints();
    applyLibrarySizes(ex.id);
    // After the fixes and grades, which read the names as written; before the combinations,
    // which are named from the cases.
    localiseExampleNames(ex.nameKey);
    generate?.(ex.nameKey);
    // A model written as code states its own self-weight rule; a fixture gets the example's.
    const stated = ex.source === 'code' ? modelStore.analysis?.selfWeight : undefined;
    const dead = stated?.[0]?.caseId ?? modelStore.model.loadCases.find((c) => (c.type || '').toUpperCase() === 'D')?.id;
    dropEmptyCases(ex.selfWeight === 'none' ? undefined : dead);
    if (!stated) stateSelfWeight(ex.selfWeight, dead);
    if (ex.combinations !== 'own') regulationCombinations(ex.combinations === 'regulation');
    if (generate) showGravityCases();
    // The empty model's default material and section stay when an example numbers its own from 2: they are no part of it.
    for (const id of [...modelStore.materials.keys()]) modelStore.removeMaterial(id);
    for (const id of [...modelStore.sections.keys()]) modelStore.removeSection(id);
  });
  uiStore.showLoads3D = !ex.loadsHidden;
}

/** The id the gallery's Bombonera has once its fourth stand is built (`completeBombonera`). */
export const BOMBONERA_COMPLETE = 'la-bombonera:complete';

/** La Bombonera opened again with the stand the boxes stand in for (`bombonera.ts`). */
export async function completeBombonera(): Promise<void> {
  const ex = PRO_EXAMPLES.find((e) => e.id === 'la-bombonera')!;
  const stage = async () => {
    const mod = await getFixture(ex.id)!() as { default?: BomboneraFixture } & BomboneraFixture;
    const fetched = mirrorBombonera(structuredClone(mod.default ?? mod));
    return async () => { await modelStore.loadExample(ex.id, undefined, { fetched }); };
  };
  await withExampleProgress(ex.nameKey, (beforeLoads) => loadExampleModel(ex, beforeLoads, stage, BOMBONERA_COMPLETE));
}

async function loadExample(ex: ProExample): Promise<boolean> {
  await withExampleProgress(ex.nameKey, beforeLoads => loadExampleModel(ex, beforeLoads));
  return true;
}

type Entry = Omit<ProExample, 'nameKey' | 'descKey' | 'purposeKey' | 'lookKey' | 'groupKey' | 'load' | 'loads'> & { loads?: ExampleLoads };

/** A card of the catalogue, its texts keyed by its id. */
export const exampleEntry = (e: Entry): ProExample => {
  const ex: ProExample = {
    loads: 'model',
    ...e,
    nameKey: `ex.${e.id}`, descKey: `ex.${e.id}.desc`, purposeKey: `ex.${e.id}.purpose`, lookKey: `ex.${e.id}.look`,
    groupKey: GROUP_KEYS[e.group],
    load: () => loadExample(ex),
  };
  return ex;
};

const entry = exampleEntry;

export const unifiedBuildingExamples = (): readonly ProExample[] => !GENERATED_BUILDING_FILES ? [] : [
  // ── Reinforced concrete buildings ── their loads, wind included, from the load generator; the
  // earthquake is for the reader to add there, with the site's zone and soil.
  entry({ id: 'pro-rc-house', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-rc-house'], group: 'rcBuildings', tags: ['pro.tagRC', 'pro.tagShells'], stats: { nodes: 27, members: 42, plates: 8 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),
  entry({ id: 'pro-rc-four-storey', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-rc-four-storey'], group: 'rcBuildings', tags: ['pro.tagRC', 'pro.tagWind'], stats: { nodes: 60, members: 116, plates: 24 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),
  entry({ id: 'pro-rc-steel-columns', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-rc-steel-columns'], group: 'rcBuildings', tags: ['pro.tagRC', 'pro.tagSteel'], stats: { nodes: 48, members: 87, plates: 18 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),
  entry({ id: 'pro-rc-lift-core', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-rc-lift-core'], group: 'rcBuildings', tags: ['pro.tagRC', 'pro.tagCore'], stats: { nodes: 164, members: 234, plates: 107 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),
  entry({ id: 'pro-rc-party-wall', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-rc-party-wall'], group: 'rcBuildings', tags: ['pro.tagRC', 'pro.tagStair'], stats: { nodes: 415, members: 406, plates: 280 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),

  // ── Steel buildings ──
  entry({ id: 'pro-plane-frame-seismic', source: 'code', group: 'steelBuildings', tags: ['pro.tagSteel', 'pro.tagSeismic'], stats: { nodes: 20, members: 28 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-twin-towers', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-twin-towers'], group: 'rcBuildings', tags: ['pro.tagRC', 'pro.tagWind'], stats: { nodes: 216, members: 460, plates: 94 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),
  entry({ id: 'pro-flat-slab-drops', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-flat-slab-drops'], group: 'rcBuildings', tags: ['pro.tagRC', 'pro.tagWind'], stats: { nodes: 244, members: 156, plates: 147 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),
  entry({ id: 'pro-ribbed-slab', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-ribbed-slab'], group: 'rcBuildings', tags: ['pro.tagRC', 'pro.tagWind'], stats: { nodes: 198, members: 328, plates: 120 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),
  entry({ id: 'pro-waffle-slab', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-waffle-slab'], group: 'rcBuildings', tags: ['pro.tagRC', 'pro.tagWind'], stats: { nodes: 891, members: 1698, plates: 800 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),
  entry({ id: 'pro-precast-joists', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-precast-joists'], group: 'rcBuildings', tags: ['pro.tagRC', 'pro.tagWind'], stats: { nodes: 198, members: 328, plates: 120 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),
  entry({ id: 'pro-composite-beams', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-composite-beams'], group: 'steelBuildings', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 102, members: 177, plates: 54 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),
  entry({ id: 'pro-car-park', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-car-park'], group: 'rcBuildings', tags: ['pro.tagRC', 'pro.tagFloorLoads'], stats: { nodes: 108, members: 206, plates: 48 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-corner-chamfer', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-corner-chamfer'], group: 'rcBuildings', tags: ['pro.tagRC', 'pro.tagSeismic'], stats: { nodes: 160, members: 240, plates: 90 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),
  entry({ id: 'pro-steel-chevron', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-steel-chevron'], group: 'steelBuildings', tags: ['pro.tagSteel', 'pro.tagSeismic'], stats: { nodes: 187, members: 270, plates: 120 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),
  entry({ id: 'pro-steel-moment-frames', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-steel-moment-frames'], group: 'steelBuildings', tags: ['pro.tagSteel', 'pro.tagSeismic'], stats: { nodes: 72, members: 145, plates: 30 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),
  entry({ id: 'pro-steel-eccentric', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-steel-eccentric'], group: 'steelBuildings', tags: ['pro.tagSteel', 'pro.tagSeismic'], stats: { nodes: 162, members: 255, plates: 100 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),
  entry({ id: 'pro-steel-tension-x', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-steel-tension-x'], group: 'steelBuildings', tags: ['pro.tagSteel', 'pro.tagSeismic'], stats: { nodes: 72, members: 185, plates: 30 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),
  entry({ id: 'pro-helical-stair', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-helical-stair'], group: 'rcBuildings', tags: ['pro.tagRC', 'pro.tagStair'], stats: { nodes: 50, members: 0, plates: 48 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),
  entry({ id: 'pro-cantilever-stair', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-cantilever-stair'], group: 'rcBuildings', tags: ['pro.tagRC', 'pro.tagStair'], stats: { nodes: 166, members: 0, shells: 121, plates: 11 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }),
  entry({ id: 'pro-steel-stair', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-steel-stair'], group: 'steelBuildings', tags: ['pro.tagSteel', 'pro.tagStair'], stats: { nodes: 56, members: 80, plates: 0 }, selfWeight: 'all', combinations: 'regulation' }),
  { ...entry({ id: 'pro-steel-building-slabs', source: 'code', codeFile: GENERATED_BUILDING_FILES['pro-steel-building-slabs'], group: 'steelBuildings', tags: ['pro.tagSteel', 'pro.tagShells'], stats: { nodes: 99, members: 153, plates: 48 }, selfWeight: 'all', combinations: 'own', loads: 'generator' }), descKey: 'ex.pro-steel-building-slabs.generatedDesc' },
  entry({ id: 'torre-irregular-con-retiros', source: 'fixture', group: 'steelBuildings', tags: ['pro.tagSteel', 'pro.tagDrift'], stats: { nodes: 556, members: 1420 }, selfWeight: 'all', combinations: 'regulation' }),

];

export const publishedBuildingExamples: readonly ProExample[] = [
  entry({ id: 'pro-plane-frame-seismic', source: 'code', group: 'firstSteps', tags: ['pro.tagSteel', 'pro.tagSeismic'], stats: { nodes: 20, members: 28 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'rc-qa-diagnostic', source: 'fixture', group: 'firstSteps', tags: ['pro.tagRC', 'pro.tagCombinations'], stats: { nodes: 18, members: 26 }, selfWeight: 'all', combinations: 'regulationAsSigned' }),
  entry({ id: '3d-building', source: 'fixture', group: 'firstSteps', tags: ['pro.tagRC', 'pro.tagDrift'], stats: { nodes: 54, members: 105 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-rc-frame-area-loads', source: 'code', group: 'buildings', tags: ['pro.tagRC', 'pro.tagFloorLoads'], stats: { nodes: 59, members: 113 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-edificio-7p', source: 'fixture', group: 'buildings', tags: ['pro.tagRC', 'pro.tagShells'], stats: { nodes: 183, members: 252, shells: 126 }, selfWeight: 'all', combinations: 'regulationAsSigned' }),
  entry({ id: 'rc-design-frame', source: 'fixture', group: 'buildings', tags: ['pro.tagRC', 'pro.tagDesign'], stats: { nodes: 180, members: 408 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-steel-building-slabs', source: 'code', group: 'buildings', tags: ['pro.tagSteel', 'pro.tagShells'], stats: { nodes: 836, members: 447, shells: 756 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'torre-irregular-con-retiros', source: 'fixture', group: 'buildings', tags: ['pro.tagSteel', 'pro.tagDrift'], stats: { nodes: 556, members: 1420 }, selfWeight: 'all', combinations: 'regulation' }),
];

/** Out of the gallery while it is curated; each stays in the catalogue, loadable by id. */
const HIDDEN_EXAMPLES = new Set([
  'pro-edificio-7p', 'pro-rc-frame-area-loads', 'rc-design-frame', 'torre-irregular-con-retiros',
  'cad-arch-only-dxf', 'cad-arch-structure-dxf', '3d-nave-industrial',
  'cable-stayed-bridge', 'geodesic-dome', 'full-stadium', 'suspension-bridge',
  'pro-plane-frame-seismic', 'rc-qa-diagnostic', '3d-building',
  'pro-rc-four-storey', 'pro-rc-steel-columns', 'pro-rc-lift-core', 'xl-diagrid-tower', 'offshore-platform',
]);

/*
 * With unified plates the generated buildings replace the published ones, which stay loadable by
 * id. Without it the generated files are not even bundled, and the load generator the buildings
 * rely on is a stub, so the published list is what there is.
 */
const buildingExamples = (): readonly ProExample[] => {
  const generated = unifiedBuildingExamples();
  if (!generated.length) return publishedBuildingExamples;
  const ids = new Set(generated.map((e) => e.id));
  return [...generated, ...publishedBuildingExamples.filter((e) => !ids.has(e.id)).map((e) => ({ ...e, hidden: true }))];
};

const CATALOGUE: readonly ProExample[] = [
  ...buildingExamples(),
  // ── From CAD ── their dead load holds the slab's weight, and their provenance lists the
  // combinations they were drafted with.
  entry({ id: 'cad-arch-only-dxf', source: 'fixture', group: 'cad', tags: ['pro.tagRC', 'pro.tagCad'], stats: { nodes: 800, members: 1000, shells: 720 }, selfWeight: 'none', combinations: 'own' }),
  entry({ id: 'cad-arch-structure-dxf', source: 'fixture', group: 'cad', tags: ['pro.tagRC', 'pro.tagCad'], stats: { nodes: 1681, members: 840, shells: 870 }, selfWeight: 'none', combinations: 'own' }),

  // ── Sheds and industrial buildings ──
  entry({ id: 'pipe-rack', source: 'fixture', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagIndustrial'], stats: { nodes: 64, members: 138 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-simple-shed', source: 'code', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 96, members: 243 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-crane-hangar', source: 'code', group: 'industrial', tags: ['pro.tagCrane', 'pro.tagPDelta'], stats: { nodes: 222, members: 467 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-two-crane-shed', source: 'code', group: 'industrial', tags: ['pro.tagCrane', 'pro.tagPDelta'], stats: { nodes: 492, members: 1163 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-four-span-shed', source: 'code', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind', 'pro.tagPDelta'], stats: { nodes: 927, members: 2546 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-aircraft-hangar', source: 'code', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind', 'pro.tagPDelta'], stats: { nodes: 303, members: 918 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: '3d-nave-industrial', source: 'fixture', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagCrane'], stats: { nodes: 232, members: 729 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-concrete-wall-storehouse', source: 'code', group: 'industrial', tags: ['pro.tagRC', 'pro.tagShells'], stats: { nodes: 480, members: 417, shells: 288 }, selfWeight: 'all', combinations: 'regulation' }),

  // ── Towers ──
  entry({ id: 'pro-guyed-tower', source: 'code', group: 'towers', tags: ['pro.tagCables', 'pro.tagPDelta'], stats: { nodes: 90, members: 261 }, selfWeight: 'all', combinations: 'regulation' }),
  // The platform's "E" is wave and current, not an earthquake: it keeps its own combinations.
  entry({ id: 'offshore-platform', source: 'fixture', group: 'towers', tags: ['pro.tagSteel', 'pro.tagOffshore'], stats: { nodes: 203, members: 860 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'xl-diagrid-tower', source: 'fixture', group: 'towers', tags: ['pro.tagScale', 'pro.tagDrift'], stats: { nodes: 1090, members: 3046 }, selfWeight: 'all', combinations: 'regulation' }),

  // ── Bridges and long spans ──
  entry({ id: 'cable-stayed-bridge', source: 'fixture', group: 'longspan', tags: ['pro.tagCables', 'pro.tagBridge'], stats: { nodes: 66, members: 113 }, selfWeight: 'all', combinations: 'regulation' }),
  { ...entry({ id: 'space-frame', source: 'fixture', group: 'longspan', tags: ['pro.tagRoof', 'pro.tagLattice'], stats: { nodes: 125, members: 388 }, selfWeight: 'all', combinations: 'regulation' }), nameKey: 'ex.spaceFrame3D', descKey: 'ex.spaceFrame3D.desc' },
  { ...entry({ id: 'hinged-arch-3d', source: 'fixture', group: 'longspan', tags: ['pro.tagBridge'], stats: { nodes: 13, members: 12 }, selfWeight: 'all', combinations: 'regulation' }), nameKey: 'ex.hingedArch3D', descKey: 'ex.hingedArch3D.desc' },
  entry({ id: 'geodesic-dome', source: 'fixture', group: 'longspan', tags: ['pro.tagRoof', 'pro.tagLattice'], stats: { nodes: 337, members: 961 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'full-stadium', source: 'fixture', group: 'longspan', tags: ['pro.tagRoof', 'pro.tagBowl'], stats: { nodes: 360, members: 870, shells: 144 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'suspension-bridge', source: 'fixture', group: 'longspan', tags: ['pro.tagCables', 'pro.tagBridge'], stats: { nodes: 374, members: 932 }, selfWeight: 'all', combinations: 'regulation' }),

  // ── Foundations ── the ribs lie inside the slab: only the slab's weight is counted.
  entry({ id: 'mat-foundation', source: 'fixture', group: 'foundations', tags: ['pro.tagFoundation', 'pro.tagSoil'], stats: { nodes: 72, members: 127, shells: 56 }, selfWeight: 'shells', combinations: 'regulation' }),

  // ── Tanks, silos and shells ──
  entry({ id: 'pro-tank-rc', source: 'recipe', group: 'shells', tags: ['pro.tagRC', 'pro.tagShells'], stats: { nodes: 481, members: 0, shells: 480 }, selfWeight: 'all', combinations: 'regulation', contents: true }),
  entry({ id: 'pro-digester', source: 'recipe', group: 'shells', tags: ['pro.tagRC', 'pro.tagShells'], stats: { nodes: 721, members: 0, shells: 720 }, selfWeight: 'all', combinations: 'regulation', contents: true }),
  entry({ id: 'pro-tank-steel', source: 'recipe', group: 'shells', tags: ['pro.tagSteel', 'pro.tagShells'], stats: { nodes: 721, members: 0, shells: 720 }, selfWeight: 'all', combinations: 'regulation', contents: true }),
  entry({ id: 'pro-elevated-tank', source: 'recipe', group: 'shells', tags: ['pro.tagRC', 'pro.tagShells'], stats: { nodes: 802, members: 0, shells: 832 }, selfWeight: 'all', combinations: 'regulation', contents: true }),
  entry({ id: 'pro-intze-tower', source: 'recipe', group: 'shells', tags: ['pro.tagRC', 'pro.tagShells'], stats: { nodes: 834, members: 0, shells: 864 }, selfWeight: 'all', combinations: 'regulation', contents: true }),
  entry({ id: 'pro-gas-sphere', source: 'recipe', group: 'shells', tags: ['pro.tagSteel', 'pro.tagShells'], stats: { nodes: 498, members: 32, shells: 512 }, selfWeight: 'all', combinations: 'regulation', contents: true }),
  entry({ id: 'pro-elevated-steel-tank', source: 'recipe', group: 'shells', tags: ['pro.tagSteel', 'pro.tagShells'], stats: { nodes: 498, members: 32, shells: 512 }, selfWeight: 'all', combinations: 'regulation', contents: true }),
  entry({ id: 'pro-steel-silo', source: 'recipe', group: 'shells', tags: ['pro.tagSteel', 'pro.tagShells'], stats: { nodes: 763, members: 24, shells: 750 }, selfWeight: 'all', combinations: 'regulation', contents: true }),
  entry({ id: 'pro-barrel-shell', source: 'recipe', group: 'shells', tags: ['pro.tagRC', 'pro.tagShells'], stats: { nodes: 375, members: 0, shells: 336 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-rc-dome', source: 'recipe', group: 'shells', tags: ['pro.tagRC', 'pro.tagShells'], stats: { nodes: 481, members: 0, shells: 480 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-hypar-umbrellas', source: 'recipe', group: 'shells', tags: ['pro.tagRC', 'pro.tagShells'], stats: { nodes: 680, members: 4, shells: 1152 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-scordelis-lo', source: 'recipe', group: 'shells', tags: ['pro.tagShells'], stats: { nodes: 289, members: 0, shells: 256 }, selfWeight: 'none', combinations: 'own' }),
  entry({ id: 'pro-pinched-cylinder', source: 'recipe', group: 'shells', tags: ['pro.tagShells'], stats: { nodes: 625, members: 0, shells: 576 }, selfWeight: 'none', combinations: 'own' }),
  entry({ id: 'pro-hemisphere-hole', source: 'recipe', group: 'shells', tags: ['pro.tagShells'], stats: { nodes: 625, members: 0, shells: 576 }, selfWeight: 'none', combinations: 'own' }),
  entry({ id: 'pro-morley-skew-plate', source: 'recipe', group: 'shells', tags: ['pro.tagShells'], stats: { nodes: 625, members: 0, shells: 576 }, selfWeight: 'none', combinations: 'own' }),
  entry({ id: 'pro-twisted-beam', source: 'recipe', group: 'shells', tags: ['pro.tagShells'], stats: { nodes: 441, members: 0, shells: 768 }, selfWeight: 'none', combinations: 'own' }),
  entry({ id: 'pro-euler-column', source: 'code', group: 'showcase', tags: ['pro.tagSteel', 'pro.tagPDelta'], stats: { nodes: 21, members: 20 }, selfWeight: 'none', combinations: 'own' }),

  // ── Cables ──
  entry({ id: 'pro-cable-net-saddle', source: 'code', group: 'longspan', tags: ['pro.tagCables', 'pro.tagPDelta'], stats: { nodes: 513, members: 952 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-hanging-roof', source: 'code', group: 'longspan', tags: ['pro.tagCables', 'pro.tagPDelta'], stats: { nodes: 393, members: 752 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-cable-wheel', source: 'code', group: 'longspan', tags: ['pro.tagCables', 'pro.tagPDelta'], stats: { nodes: 684, members: 2484 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-stadium-cable-ring', source: 'code', group: 'longspan', tags: ['pro.tagCables', 'pro.tagPDelta'], stats: { nodes: 1392, members: 3984 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-geiger-dome', source: 'code', group: 'longspan', tags: ['pro.tagCables', 'pro.tagPDelta'], stats: { nodes: 160, members: 304 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-tensegrity-tower', source: 'code', group: 'towers', tags: ['pro.tagCables', 'pro.tagPDelta'], stats: { nodes: 36, members: 117 }, selfWeight: 'all', combinations: 'own' }),

  // ── Stadiums ──
  entry({ id: 'pro-full-stadium', source: 'code', group: 'longspan', tags: ['pro.tagRC', 'pro.tagSteel', 'pro.tagWind'], stats: { nodes: 924, members: 1984 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-grandstand-truss-roof', source: 'code', group: 'longspan', tags: ['pro.tagSteel', 'pro.tagWind', 'pro.tagPDelta'], stats: { nodes: 252, members: 611 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-racecourse-stand', source: 'code', group: 'longspan', tags: ['pro.tagRC', 'pro.tagWind'], stats: { nodes: 328, members: 255, shells: 208 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-retractable-roof', source: 'code', group: 'longspan', tags: ['pro.tagSteel', 'pro.tagPDelta'], stats: { nodes: 494, members: 1188 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-giant-wheel', source: 'code', group: 'longspan', tags: ['pro.tagCables', 'pro.tagPDelta'], stats: { nodes: 363, members: 1058 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-roller-coaster', source: 'code', group: 'longspan', tags: ['pro.tagSteel'], stats: { nodes: 352, members: 736 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-velodrome', source: 'code', group: 'longspan', tags: ['pro.tagRoof', 'pro.tagWind'], stats: { nodes: 231, members: 430 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-arena-space-grid', source: 'recipe', group: 'longspan', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 849, members: 3128 }, selfWeight: 'all', combinations: 'regulation' }),

  // ── Timber and masonry ──
  entry({ id: 'pro-timber-roof-truss', source: 'code', group: 'industrial', tags: ['pro.tagRoof', 'pro.tagWind'], stats: { nodes: 63, members: 131 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-glulam-portal', source: 'code', group: 'industrial', tags: ['pro.tagRoof', 'pro.tagWind'], stats: { nodes: 90, members: 187 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-glulam-arches', source: 'code', group: 'industrial', tags: ['pro.tagRoof', 'pro.tagWind'], stats: { nodes: 99, members: 202 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-timber-frame-house', source: 'code', group: 'buildings', tags: ['pro.tagShells', 'pro.tagWind'], stats: { nodes: 655, members: 1004, shells: 672 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-clt-tower', source: 'code', group: 'buildings', tags: ['pro.tagShells', 'pro.tagWind'], stats: { nodes: 412, members: 416, shells: 352 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-timber-gridshell', source: 'code', group: 'industrial', tags: ['pro.tagRoof', 'pro.tagPDelta'], stats: { nodes: 247, members: 402 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-confined-masonry-house', source: 'code', group: 'buildings', tags: ['pro.tagShells', 'pro.tagSeismic'], stats: { nodes: 107, members: 48, shells: 96, plates: 5 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-bearing-masonry', source: 'code', group: 'buildings', tags: ['pro.tagShells', 'pro.tagSeismic'], stats: { nodes: 345, members: 126, shells: 396, plates: 18 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-catalan-vault', source: 'code', group: 'shells', tags: ['pro.tagShells'], stats: { nodes: 117, members: 0, shells: 96 }, selfWeight: 'all', combinations: 'own' }),

  entry({ id: 'pro-clad-rack', source: 'code', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 792, members: 2391 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-rect-tank', source: 'code', group: 'shells', tags: ['pro.tagRC', 'pro.tagShells'], stats: { nodes: 246, members: 0, shells: 236 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-skybridge', source: 'code', group: 'buildings', tags: ['pro.tagRC', 'pro.tagSteel'], stats: { nodes: 157, members: 315, shells: 20 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-folded-plates', source: 'code', group: 'shells', tags: ['pro.tagRC', 'pro.tagShells'], stats: { nodes: 199, members: 32, shells: 160, plates: 10 }, selfWeight: 'all', combinations: 'own' }),

  // ── Sheds ──
  entry({ id: 'pro-shed-arch', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 308, members: 767 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-court-roof', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 252, members: 623 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-sawtooth-shed', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 354, members: 857 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-shed-portal', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 35, members: 58 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-shed-pratt-lattice', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 360, members: 799 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-shed-lean-to', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 120, members: 291 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-shed-cold-formed', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 120, members: 299 }, selfWeight: 'all', combinations: 'regulation' }),

  entry({ id: 'pro-rc-silo', source: 'recipe', group: 'shells', tags: ['pro.tagRC', 'pro.tagShells'], stats: { nodes: 649, members: 0, shells: 648 }, selfWeight: 'all', combinations: 'regulation', contents: true }),
  entry({ id: 'pro-silo-battery', source: 'recipe', group: 'shells', tags: ['pro.tagSteel', 'pro.tagShells'], stats: { nodes: 3052, members: 96, shells: 3000 }, selfWeight: 'all', combinations: 'regulation', contents: true }),
  entry({ id: 'pro-pallet-rack', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagIndustrial'], stats: { nodes: 120, members: 214 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-cantilever-rack', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagIndustrial'], stats: { nodes: 64, members: 70 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-equipment-platform', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagIndustrial'], stats: { nodes: 24, members: 60 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-transfer-tower', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagIndustrial'], stats: { nodes: 40, members: 88 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-pipe-rack-modules', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagIndustrial'], stats: { nodes: 78, members: 158 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-pipe-bridge', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagIndustrial'], stats: { nodes: 48, members: 152 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-boiler-frame', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagIndustrial'], stats: { nodes: 40, members: 86 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-conveyor-gallery', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagIndustrial'], stats: { nodes: 142, members: 468 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-gantry-crane', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagIndustrial'], stats: { nodes: 30, members: 45 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-solar-carport', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 56, members: 97 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-solar-tables', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 72, members: 103 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-truss-comparator', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 307, members: 558 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-space-grid-square', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 337, members: 1176 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-space-grid-four-columns', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 317, members: 1156 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-space-grid-cantilever', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 275, members: 972 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-space-grid-hangar', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 434, members: 1557 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-space-grid-triangle', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 325, members: 1244 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-space-grid-hexagon', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 252, members: 787 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-canopy-fuel', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 49, members: 56 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-canopy-toll', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 56, members: 91 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-canopy-hung', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 20, members: 23 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-barrel-vault-double', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 421, members: 1568 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-barrel-vault-tied', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 187, members: 517 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-lattice-hypar', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 169, members: 456 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-lattice-wave', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 187, members: 506 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-lattice-conoid', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 143, members: 382 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-lattice-torus', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 224, members: 608 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-lattice-groin', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 169, members: 456 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-hyperboloid-pavilion', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 192, members: 528 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-gridshell-ties', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 176, members: 625 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-gridshell-courtyard', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 169, members: 456 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-gridshell-wave', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 176, members: 475 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-tree-market', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 433, members: 828 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-tree-terminal', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 437, members: 838 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-dome-schwedler', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 216, members: 600 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-dome-lamella', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 216, members: 600 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-dome-ribbed', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 216, members: 408 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-umbrellas-steel', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 155, members: 538 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-dome-geodesic', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 193, members: 540 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-dome-double-layer', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel'], stats: { nodes: 313, members: 1152 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-billboard-monopole', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 43, members: 92 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-sign-flag', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 16, members: 22 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-billboard-two-towers', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 158, members: 529 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-sign-gantry', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 182, members: 560 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-tower-crane', source: 'recipe', group: 'industrial', tags: ['pro.tagSteel', 'pro.tagWind'], stats: { nodes: 179, members: 519 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-bridge-pratt-through', source: 'code', group: 'longspan', tags: ['pro.tagSteel', 'pro.tagBridge'], stats: { nodes: 227, members: 313, plates: 80 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-bridge-warren-deck', source: 'code', group: 'longspan', tags: ['pro.tagSteel', 'pro.tagBridge'], stats: { nodes: 215, members: 323, plates: 80 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-bridge-k-truss', source: 'code', group: 'longspan', tags: ['pro.tagSteel', 'pro.tagBridge'], stats: { nodes: 353, members: 507, plates: 120 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-bridge-baltimore', source: 'code', group: 'longspan', tags: ['pro.tagSteel', 'pro.tagBridge'], stats: { nodes: 343, members: 475, plates: 120 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-bridge-parker', source: 'code', group: 'longspan', tags: ['pro.tagSteel', 'pro.tagBridge'], stats: { nodes: 281, members: 391, plates: 100 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-bridge-rail-continuous', source: 'code', group: 'longspan', tags: ['pro.tagSteel', 'pro.tagBridge'], stats: { nodes: 584, members: 862, plates: 168 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-pedestrian-truss-bridge', source: 'code', group: 'longspan', tags: ['pro.tagSteel', 'pro.tagBridge'], stats: { nodes: 180, members: 298, plates: 36 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-arch-rc-deck', source: 'code', group: 'longspan', tags: ['pro.tagRC', 'pro.tagBridge'], stats: { nodes: 447, members: 565, plates: 160 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-arch-bowstring', source: 'code', group: 'longspan', tags: ['pro.tagRC', 'pro.tagBridge'], stats: { nodes: 539, members: 687, plates: 160 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-arch-network', source: 'code', group: 'longspan', tags: ['pro.tagRC', 'pro.tagBridge'], stats: { nodes: 539, members: 709, plates: 160 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-arch-steel-deck', source: 'code', group: 'longspan', tags: ['pro.tagRC', 'pro.tagBridge'], stats: { nodes: 447, members: 565, plates: 160 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-arch-mid-deck', source: 'code', group: 'longspan', tags: ['pro.tagRC', 'pro.tagBridge'], stats: { nodes: 609, members: 761, plates: 180 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-arch-basket-handle', source: 'code', group: 'longspan', tags: ['pro.tagRC', 'pro.tagBridge'], stats: { nodes: 538, members: 650, plates: 160 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-arch-one-side', source: 'code', group: 'longspan', tags: ['pro.tagRC', 'pro.tagBridge'], stats: { nodes: 360, members: 419, plates: 120 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-arch-inclined-footbridge', source: 'code', group: 'longspan', tags: ['pro.tagSteel', 'pro.tagBridge'], stats: { nodes: 84, members: 141 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-girder-pretensioned', source: 'code', group: 'longspan', tags: ['pro.tagRC', 'pro.tagBridge'], stats: { nodes: 119, members: 110, plates: 40 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-girder-continuous', source: 'code', group: 'longspan', tags: ['pro.tagSteel', 'pro.tagBridge'], stats: { nodes: 255, members: 238, plates: 120 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-box-post-tensioned', source: 'code', group: 'longspan', tags: ['pro.tagRC', 'pro.tagBridge'], stats: { nodes: 53, members: 52 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-box-curved', source: 'code', group: 'longspan', tags: ['pro.tagRC', 'pro.tagBridge'], stats: { nodes: 47, members: 46 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-balanced-cantilever', source: 'code', group: 'longspan', tags: ['pro.tagRC', 'pro.tagBridge'], stats: { nodes: 91, members: 90 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-slab-on-piles', source: 'code', group: 'longspan', tags: ['pro.tagRC', 'pro.tagBridge'], stats: { nodes: 372, members: 9, plates: 320 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-integral-bridge', source: 'code', group: 'longspan', tags: ['pro.tagRC', 'pro.tagBridge'], stats: { nodes: 97, members: 96 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-stayed-semifan-h', source: 'code', group: 'longspan', tags: ['pro.tagCables', 'pro.tagBridge'], stats: { nodes: 251, members: 338 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-stayed-single-pylon', source: 'code', group: 'longspan', tags: ['pro.tagCables', 'pro.tagBridge'], stats: { nodes: 133, members: 192 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-stayed-harp', source: 'code', group: 'longspan', tags: ['pro.tagCables', 'pro.tagBridge'], stats: { nodes: 219, members: 298 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-stayed-fan', source: 'code', group: 'longspan', tags: ['pro.tagCables', 'pro.tagBridge'], stats: { nodes: 199, members: 278 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-stayed-a-pylon', source: 'code', group: 'longspan', tags: ['pro.tagCables', 'pro.tagBridge'], stats: { nodes: 229, members: 308 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-stayed-y-pylon', source: 'code', group: 'longspan', tags: ['pro.tagCables', 'pro.tagBridge'], stats: { nodes: 207, members: 286 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-stayed-inclined-pylon', source: 'code', group: 'longspan', tags: ['pro.tagCables', 'pro.tagBridge'], stats: { nodes: 66, members: 83 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-extradosed', source: 'code', group: 'longspan', tags: ['pro.tagCables', 'pro.tagBridge'], stats: { nodes: 161, members: 232 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-suspension-three-span', source: 'code', group: 'longspan', tags: ['pro.tagCables', 'pro.tagPDelta'], stats: { nodes: 313, members: 410 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-suspension-self-anchored', source: 'code', group: 'longspan', tags: ['pro.tagCables', 'pro.tagPDelta'], stats: { nodes: 213, members: 282 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-footings-isolated', source: 'code', group: 'foundations', tags: ['pro.tagFoundation', 'pro.tagSoil'], stats: { nodes: 27, members: 42 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-footings-strap-combined', source: 'code', group: 'foundations', tags: ['pro.tagFoundation', 'pro.tagSoil'], stats: { nodes: 27, members: 44 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-pile-cap-four', source: 'code', group: 'foundations', tags: ['pro.tagFoundation', 'pro.tagSoil'], stats: { nodes: 2, members: 1 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-pile-group-lateral', source: 'code', group: 'foundations', tags: ['pro.tagFoundation', 'pro.tagSoil'], stats: { nodes: 226, members: 109, shells: 96 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-wind-turbine-footing', source: 'code', group: 'foundations', tags: ['pro.tagFoundation', 'pro.tagSoil'], stats: { nodes: 301, members: 0, shells: 284 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-machine-foundation', source: 'code', group: 'foundations', tags: ['pro.tagFoundation', 'pro.tagSoil'], stats: { nodes: 91, members: 0, shells: 72 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-slab-on-grade', source: 'code', group: 'foundations', tags: ['pro.tagFoundation', 'pro.tagSoil'], stats: { nodes: 625, members: 0, shells: 576 }, selfWeight: 'all', combinations: 'regulation' }),
  entry({ id: 'pro-cantilever-wall', source: 'code', group: 'foundations', tags: ['pro.tagFoundation', 'pro.tagSoil'], stats: { nodes: 165, members: 0, shells: 140 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-counterfort-wall', source: 'code', group: 'foundations', tags: ['pro.tagFoundation', 'pro.tagSoil'], stats: { nodes: 284, members: 0, shells: 276 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-anchored-sheet-pile', source: 'code', group: 'foundations', tags: ['pro.tagFoundation', 'pro.tagSoil'], stats: { nodes: 26, members: 25 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-strutted-diaphragm-wall', source: 'code', group: 'foundations', tags: ['pro.tagFoundation', 'pro.tagSoil'], stats: { nodes: 39, members: 38 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-buried-tank', source: 'code', group: 'foundations', tags: ['pro.tagFoundation', 'pro.tagSoil'], stats: { nodes: 322, members: 0, shells: 320 }, selfWeight: 'all', combinations: 'own' }),
  entry({ id: 'pro-bridge-abutment', source: 'code', group: 'foundations', tags: ['pro.tagFoundation', 'pro.tagSoil'], stats: { nodes: 271, members: 0, shells: 244 }, selfWeight: 'all', combinations: 'own' }),

  // ── Showcase ──
  entry({ id: 'la-bombonera', source: 'fixture', group: 'showcase', tags: ['pro.tagBowl', 'pro.tagScale'], stats: { nodes: 7790, members: 6872, shells: 5840 }, selfWeight: 'all', combinations: 'regulation', loadsHidden: true }),
];

export const PRO_EXAMPLES: readonly ProExample[] = CATALOGUE.map((e) => (HIDDEN_EXAMPLES.has(e.id) ? { ...e, hidden: true } : e));

/** What the gallery and the start card offer. */
export const SHOWN_PRO_EXAMPLES: readonly ProExample[] = PRO_EXAMPLES.filter((e) => !e.hidden);

/**
 * The catalogue grouped for display, in `PRO_EXAMPLE_GROUP_ORDER`, each group in the order it is
 * listed. A group with no examples is dropped rather than rendered empty.
 */
export function proExampleGroups(translate: (key: string) => string): ProExampleGroup[] {
  return PRO_EXAMPLE_GROUP_ORDER.map((group) => ({
    group,
    title: translate(GROUP_KEYS[group]),
    examples: unifiedPlates() ? SHOWN_PRO_EXAMPLES.filter(ex => ex.group === group)
      : SHOWN_PRO_EXAMPLES.filter(ex => ex.group === group).sort((a, b) => a.stats.nodes - b.stats.nodes),
  })).filter((g) => g.examples.length > 0);
}

/** Whether a card earns the heavy-model warning: four figures of nodes. */
export function isHeavyExample(ex: ProExample): boolean {
  return ex.stats.nodes >= 1000;
}
