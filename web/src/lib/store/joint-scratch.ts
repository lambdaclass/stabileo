/**
 * A joint modelled from scratch put into the app: its frame in a project of its own (the one open
 * is left as it is), solved, with a typology proposed for the joint and the joint set apart for
 * the finite element analysis.
 */
import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { tabManager } from './tabs.svelte';
import { loadFixture, validateFixtureReferences } from '../templates/load-fixture';
import { runGlobalSolve } from '../engine/live-calc';
import { scratchJointModel, type ScratchSpec } from '../connection/fe/scratch';
import { feJoints, proposeFeJoint, setJointApart } from './joint-fe.svelte';

export type ScratchOutcome =
  | { nodeId: number; noteKey: string | null }
  | { problemKey: string };

export async function createScratchJoint(spec: ScratchSpec, name: string): Promise<ScratchOutcome> {
  const model = scratchJointModel(spec);
  if ('problemKey' in model) return model;
  if (modelStore.nodes.size > 0) tabManager.createTab();
  uiStore.analysisMode = 'pro';
  validateFixtureReferences(model.json);
  modelStore.batch(() => {
    modelStore.clear();
    loadFixture({ ...model.json, name }, modelStore.fixtureApi() as never);
  });
  modelStore.refreshCanonicalSections();
  modelStore.bumpModelVersion();
  await runGlobalSolve();
  const joint = feJoints().find((j) => j.nodeId === model.joint);
  if (!joint) return { problemKey: 'jointFe.scratch.notSolved' };
  const noteKey = proposeFeJoint(joint);
  setJointApart(joint.nodeId, true);
  return { nodeId: joint.nodeId, noteKey };
}
