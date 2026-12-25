import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ADV_FUNCTIONS } from '../../../advanced/catalog';
import { paletteActions } from '../../../pro/palette-actions';
import { buildProStages, proCmds } from '../../../pro/stages';
import { modelStore, uiStore } from '../../../store';
import { PRO_ANALYSES } from '../../../store/pro-analyses.svelte';
import { ENTITIES, type Entity } from '../../capabilities/changes/apply';
import { PROJECT } from '../../capabilities/changes/fields';
import { appCommands } from '..';
import { DONE_BY } from '../pro';

const WEB = join(__dirname, '../../../../..');
const source = (file: string) => readFileSync(join(WEB, 'src', file), 'utf8');
const idsIn = (mode: '2d' | '3d' | 'pro') => { uiStore.analysisMode = mode; return appCommands().map((c) => c.id); };
afterEach(() => { uiStore.analysisMode = '3d'; });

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

  it('what edit_model leaves to a command names one that exists', () => {
    const ids = new Set(idsIn('pro'));
    const named = Object.values(PROJECT as Record<string, { own?: string }>).flatMap((f) => (f.own?.startsWith('use_app ') ? [f.own.slice(8)] : []));
    expect(named.length).toBeGreaterThan(3);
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
  'use_app loads': 'addUserSpectrum removeUserSpectrum', 'use_app design': 'setDesignDecisions batchDesign reinforcementTransaction', 'use_app act-examples': 'loadExample',
  'use_app solve': 'solve solveAsync solveAnalysis solveLoadSets2D solveCombinations solve3D solve3DAsync solveCasesOnly3D solveCombinations3D solveCombinations3DParallel', 'use_app influenceLines': 'computeInfluenceLine',
};
/** Plumbing: reads, and what the app does to itself around a change (undo, loading a file, its own caches). */
const PLUMBING = new Set(('announceNewProject restoreReinforcementOnly restoreFoundationOnly restoreDesignOnly restoreViewsOnly bumpModelVersion followMember withoutUndo amendLastStep batch batchFoundation bulkMutate bulkShells loadsByTarget snapshot '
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
