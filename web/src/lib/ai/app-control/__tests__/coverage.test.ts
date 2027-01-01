import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADV_FUNCTIONS } from '../../../advanced/catalog';
import { paletteActions } from '../../../pro/palette-actions';
import { buildProStages, proCmds } from '../../../pro/stages';
import { modelStore, uiStore } from '../../../store';
import { PRO_ANALYSES } from '../../../store/pro-analyses.svelte';
import { ENTITIES, type Entity } from '../../capabilities/changes/apply';
import { COMBINATION, FOOTING, GROUP, LOAD_CASE, LOADS, MATERIAL, MEMBER, NODE, PROJECT, SECTION, SHELL, SOIL, SUPPORT } from '../../capabilities/changes/fields';
import { appCommands } from '..';
import { DONE_BY } from '../pro';

const WEB = join(__dirname, '../../../../..');
const source = (file: string) => readFileSync(join(WEB, 'src', file), 'utf8');
const idsIn = (mode: '2d' | '3d' | 'pro') => { uiStore.analysisMode = mode; return appCommands().map((c) => c.id); };
afterEach(() => { vi.unstubAllGlobals(); uiStore.analysisMode = '3d'; });

describe('every command of the app is the assistant\'s too', () => {
  it.each(['2d', '3d', 'pro'] as const)('no two commands answer to one name in %s', (mode) => {
    const ids = idsIn(mode);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it('PRO: the ribbon and the command search, whole', () => {
    const ids = new Set(idsIn('pro')), nothing = () => {};
    const stages = buildProStages({ solved: false, canSolve: false, canReport: false, design: true, onSolve: nothing, onReport: nothing, onRebar3D: nothing, canRebar3D: () => false, rebar3DMissingSteps: () => [] });
    const all = [...proCmds(stages), ...paletteActions().map((a) => a.cmd)].map((c) => c.id);
    expect(all.filter((id) => !ids.has(DONE_BY[id] ?? id))).toEqual([]);
  });

  it('PRO: every analysis says how it is run from its panel', () => {
    const panels = ['ProAdvancedTab', 'ProMovingLoadsPanel', 'ProStagedPanel', 'dynamics/TimeHistoryPanel'].map((f) => source(`components/pro/${f}.svelte`)).join('\n');
    const offered = [...panels.matchAll(/(?:offerStudy|offered)\('(\w+)'/g)].map((m) => m[1]);
    expect(offered.sort()).toEqual([...PRO_ANALYSES].sort());
  });

  it('Basic: every advanced function, and every command of the ribbon', () => {
    const plane = new Set(idsIn('2d')), space = new Set(idsIn('3d'));
    expect(ADV_FUNCTIONS.filter((f) => !plane.has(f.id)).map((f) => f.id)).toEqual([]);
    expect(ADV_FUNCTIONS.filter((f) => !f.requires.plane && !space.has(f.id)).map((f) => f.id)).toEqual([]);
    const by: Record<string, string> = {
      ...Object.fromEntries(['none', 'deformed', 'axial', 'momentY', 'shearZ', 'moment', 'shear', 'torsion', 'stress'].map((d) => [d, 'show_results'])),
      ...Object.fromEntries(['move', 'select', 'materials', 'sections', 'node', 'element', 'support', 'load', 'model', 'advanced'].map((p) => [p, 'open'])), solve: 'solve', edu: '',
    };
    const ribbon = [...new Set([...source('components/ribbon/Ribbon.svelte').matchAll(/\{\s*id: '(\w+)',\s*icon:/g)].map((m) => m[1]!))];
    expect(ribbon.length).toBeGreaterThan(15);
    expect(ribbon.filter((id) => by[id] === undefined || (by[id] && !plane.has(by[id]!)))).toEqual([]);
  });

  it.each(['stabileo.com', 'staging.stabileo.com'])('what edit_model leaves to a command names one that exists on %s', (hostname) => {
    vi.stubGlobal('location', { hostname });
    const ids = new Set(idsIn('pro'));
    const tables = [NODE, MEMBER, SECTION, MATERIAL, SUPPORT, SHELL, LOAD_CASE, COMBINATION, GROUP, FOOTING, SOIL, PROJECT, ...Object.values(LOADS)] as Array<Record<string, { own?: string }>>;
    const named = tables.flatMap((table) => Object.values(table).flatMap((f) => (f.own?.startsWith('use_app ') ? [f.own.slice(8)] : [])));
    expect(named.length).toBeGreaterThan(10);
    expect(named.filter((id) => !ids.has(id))).toEqual([]);
  });
});

/** Each way the app has of changing a project, by who does it for the assistant: an entity of edit_model or a command. */
const CHANGES: Readonly<Partial<Record<Entity | `use_app ${string}`, string>>> = {
  node: 'addNode addNodeWelded addNodesWelded updateNode updateNodeZ renameNode removeNode removeNodes',
  member: 'addElement updateElement reverseElement renameElement removeElement deleteEntities subdivideElement splitElementAtPoint splitMember toggleRelease toggleHinge toggleHinge3D setSlide setElementJoint updateElementMaterial updateElementSection updateElementLocalY rotateElementLocalAxes setElementOffset setElementsOffset setElementDesign setSteelCheckData setSteelBracing',
  section: 'addSection updateSection removeSection', material: 'addMaterial updateMaterial removeMaterial setMaterialDesign defaultSteel',
  support: 'addSupport addSupports addSupportEntry updateSupport removeSupport',
  load: 'addNodalLoad addDistributedLoad addPointLoadOnElement addThermalLoad addNodalLoad3D addDistributedLoad3D addPointLoadOnElement3D addSurfaceLoad3D addThermalLoadQuad3D addLoadEntry addLoadEntries replaceLoads updateLoad removeLoad removeLoads',
  load_case: 'addLoadCase updateLoadCase updateLoadCaseType updateLoadCaseFields updateLoadCaseId ensureLoadCase removeLoadCase markLoadCaseAxisNamed',
  combination: 'addCombination updateCombination removeCombination',
  shell: 'addPlate updatePlate removePlate addQuad updateQuad removeQuad addShellEntry removeShells updateQuadNodes updatePlateNodes setQuadCurved setShellOffset',
  link: 'addConstraint replaceConstraint removeConstraint clearConstraints', spring_link: 'addConnector updateConnector removeConnector clearConnectors',
  footing: 'addFooting updateFooting removeFooting clearFootings', soil: 'addSoilProfile updateSoilProfile removeSoilProfile setDefaultSoilProfile',
  group: 'addGroup renameGroup setGroupMembers setGroupData removeGroup',
  project: 'setGrid setProjectInfo setAnalysis adoptAnalysis setDeflectionLimits setMassSource setNotes setDesignData setResultScopes setCombinationRules',
  'use_app timeHistory': 'setDynamics', 'use_app view': 'saveView updateView renameView removeView', 'use_app act-templates': 'setUnderlays', 'use_app foundations': 'setFootingMatPreferences',
  'use_app loads': 'addUserSpectrum removeUserSpectrum', 'use_app design_concrete': 'setDesignDecisions batchDesign reinforcementTransaction', 'use_app act-examples': 'loadExample',
  'use_app solve': 'solve solveAsync solveAnalysis solveLoadSets2D solveCombinations solve3D solve3DAsync solveCasesOnly3D solveCombinations3D solveCombinations3DParallel', 'use_app influenceLines': 'computeInfluenceLine',
};
/** Plumbing: reads, and what the app does to itself around a change (undo, loading a file, its own caches). */
const PLUMBING = new Set(('announceNewProject restoreReinforcementOnly restoreFoundationOnly restoreDesignOnly restoreViewsOnly bumpModelVersion followMember withoutUndo amendLastStep batch batchFoundation batchViews bulkMutate bulkShells loadsByTarget snapshot '
  + 'untilSettled settlePending restore markProvenanceReviewed ensureSpaceCoordinates spaceBeforeWeld remapNodeReferences referencedNodeIds groupsOf footingsOnNode footingMatPreferences clear replaceModelData hasJoint3D getElementsAtNode getReleasesAtNode '
  + 'getHingesAtNode hasSlidingJoints buildSolverInput getLoadCaseColor getLoadCaseName casesOnSpectrum buildSolverInput3D buildMeshedSolverInput3D singleSolveInput3D fixtureApi refreshCanonicalSections getNode getElementLength getElementAngleAtNode').split(' '));

it('every way of changing the model is an entity of edit_model or a command, and a new one is told here', () => {
  const owned = Object.values(CHANGES).flatMap((names) => names!.split(' '));
  const methods = Object.entries(Object.getOwnPropertyDescriptors(modelStore)).filter(([name, d]) => typeof d.value === 'function' && !name.startsWith('_')).map(([name]) => name);
  expect(methods.filter((name) => !owned.includes(name) && !PLUMBING.has(name))).toEqual([]);
  expect(owned.filter((name) => !methods.includes(name))).toEqual([]);
  const ids = new Set(idsIn('pro'));
  expect(Object.keys(CHANGES).filter((who) => (who.startsWith('use_app ') ? !ids.has(who.slice(8)) : !(ENTITIES as readonly string[]).includes(who)))).toEqual([]);
});

/** What the drawing panels call of `model/edit` that no command of the assistant does by its name, and who does it for it. */
const BY_OTHER_MEANS: Readonly<Record<string, string>> = {
  perpendicularMember: 'edit_model: a member from the node to a point of the other', midpointMember: 'edit_model: a member between two points', constructionPreview: 'a preview',
  taperMembers: 'edit_model: taper', validateTaper: 'edit_model: taper', unifyProperties: 'edit_model: set section, then remove the unused',
  mergeCoincidentNodes: 'cleanUpModel', removeDuplicateMembers: 'cleanUpModel', removeOrphanNodes: 'cleanUpModel', removeZeroLengthMembers: 'cleanUpModel', zeroLengthMembers: 'cleanUpModel',
  repeatedProperties: 'a count', designDocumentFields: 'a notice', parseSpacings: 'reads what is typed', detach: 'the ghost', fragmentOf: 'the ghost', vesselOutline: 'a preview', dot: 'arithmetic',
  generateMesh: 'applyMesh', modelPoints: 'applyMesh', displayLengthPoint: 'reads what is typed', originPoint: 'reads what is typed', readLengthPoint: 'reads what is typed',
  mirrorSelectionInPlace: 'transformInPlace', rotateSelectionInPlace: 'transformInPlace',
};
it('every operation of the Transform, Edit and Shells panels is within the assistant\'s reach', () => {
  const panels = ['components/pro/ProTransformPanel.svelte', 'components/pro/ProEditPanel.svelte', 'components/pro/ProSurfaces.svelte', 'components/pro/ProMesher.svelte', 'components/ContextMenu.svelte'].map(source).join('\n');
  const used = new Set([...panels.matchAll(/import \{([^}]*)\} from '[^']*model\/edit\/[^']*'/g)].flatMap((m) => m[1]!.split(',').map((n) => n.trim()).filter((n) => /^[a-z]/.test(n) && !n.startsWith('type '))));
  expect(used.size).toBeGreaterThan(25);
  const ops = source('lib/ai/app-control/edit-ops.ts') + source('lib/ai/app-control/shell-ops.ts');
  expect([...used].filter((n) => !new RegExp(`\\b${n}\\b`).test(ops) && !BY_OTHER_MEANS[n])).toEqual([]);
  expect(Object.keys(BY_OTHER_MEANS).filter((n) => !used.has(n))).toEqual([]);
});
