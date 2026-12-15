/**
 * The workspace's own inputs, produced by the real chain — computed once per FILE.
 *
 * ── Why this exists ────────────────────────────────────────────────
 *
 * Everything that is about the 3-D workspace's COST, and everything that is about which family
 * a bar belongs to, has to be asserted against a real building. A three-bar literal cannot tell
 * you that 11 340 slab bars stopped being counted as columns, and it cannot tell you that a
 * toggle stopped rebuilding 20 917 tubes.
 *
 * But the chain is expensive — load, solve, design, detail, floor-design, project — and the
 * suites that need it need the SAME starting point. So it is memoised per module: Vitest
 * isolates modules per test file, so each file gets its own instance and no test can observe
 * another file's state. Within a file the result is READ-ONLY by contract.
 *
 * Nothing here computes anything the callers are about. It runs the production entry points
 * with production arguments and hands back what the panel itself would hold: the document, the
 * projected scene, and the design outcomes the status join needs.
 */

import { expect } from 'vitest';
import { runWithWorkerYields, yieldToEventLoop } from '../../../../../__tests__/worker-yield';
import { modelStore } from '../../../../store/model.svelte';
import { resultsStore } from '../../../../store/results.svelte';
import { detailingStore } from '../../../../store/detailing.svelte';
import { designRunStore } from '../../../../store/design-run.svelte';
import { verificationStore } from '../../../../store/verification.svelte';
import { isSolverReady } from '../../../wasm-solver';
import { buildSceneModel, type SceneModel } from '../../scene-model';
import { membersFromModel } from '../../member-geometry';
import type { DocumentAssembly, DocumentModel } from '../../document-model';
import type { DesignOutcomeSummary } from '../../element-status';
import '../../../design/adapters/cirsoc201-adapter';
import '../../../design/adapters/unsupported-adapter';
import releasedBuilding from '../../../../../../legacy-projects/fixtures/pro-edificio-7p@b7b3468d045905ef9a36452d9b9bbc2f819b0c58.json';
import { stateSuiteLateral } from '../../../../store/__tests__/suite-lateral';
import { stateSuiteCovers } from '../../../../store/__tests__/suite-covers';

export interface WorkspaceScene {
  frameIds: number[];
  doc: DocumentModel;
  /** The UNFILTERED scene, which is what the viewport builds geometry from. */
  scene: SceneModel;
  /** The design outcomes, keyed by member, exactly as `RebarWorkspace` derives them. */
  outcomes: Map<number, DesignOutcomeSummary>;
}

/**
 * A variant of a committed example with some members turned about their own axis.
 *
 * The provisional-biaxial path needs beams that genuinely bend about both axes. The flagship
 * building used to supply five — but their secondary moments came from a shell drilling term
 * that held floor nodes against rotation about the vertical, and once that was corrected their
 * ratio fell from 0.11–0.24 to 0.010–0.028. A beam turned about its axis under gravity bends
 * about both of its own axes for a reason that is real: M·cos θ and M·sin θ.
 */
export interface Variant {
  rollBeams?: { ids: readonly number[]; degrees: number };
  unheldNodes?: readonly number[];
  releasedUpperColumns?: true;
}

/** The five beams the flagship building's biaxial tests turn, and by how much. */
export const ROLLED_BEAMS = { rollBeams: { ids: [88, 151, 153, 157, 164], degrees: 20 } } satisfies Variant;

/** The flagship building as released before `example-core-foundation`, its core held at node 1 alone. */
export const RELEASED_CORE: Variant = { unheldNodes: [118, 119, 120], releasedUpperColumns: true };

/** Apply a variant to the loaded model, before it is solved. */
export function applyVariant(variant: Variant): void {
  if (variant.releasedUpperColumns) {
    const upper = releasedBuilding.elements.filter(e => e.sectionId === 3);
    expect(upper).toHaveLength(48);
    for (const { id, nodeI, nodeJ, sectionId } of upper) {
      expect(modelStore.elements.get(id)).toMatchObject({ nodeI, nodeJ, type: 'frame' });
      modelStore.updateElementSection(id, sectionId);
    }
  }
  for (const nodeId of variant.unheldNodes ?? []) {
    const held = [...modelStore.supports.values()].filter((s) => s.nodeId === nodeId);
    expect(held.length, `node ${nodeId} is held in the loaded example`).toBe(1);
    modelStore.removeSupport(held[0].id);
  }
  for (const id of variant.rollBeams?.ids ?? []) {
    const e = modelStore.elements.get(id);
    expect(e, `element ${id} exists in the loaded example`).toBeTruthy();
    modelStore.updateElement(id, { rollAngle: ((e!.rollAngle ?? 0) + variant.rollBeams!.degrees) % 360 });
  }
}

export function loadedFrameIds() {
  return [...modelStore.model.elements.values()].filter(e => e.type === 'frame').map(e => e.id);
}

export function expectFrameProjection(frameIds: readonly number[], doc: DocumentModel, scene: SceneModel) {
  const sorted = (ids: readonly number[]) => [...ids].sort((a, b) => a - b);
  const frames = scene.solids.filter(s => s.kind === 'beam' || s.kind === 'column');
  expect(sorted(frames.flatMap(s => s.elementIds)), 'model frames reach the scene').toEqual(sorted(frameIds));
  const key = (assembly: string, bar: string, owners: readonly number[]) => JSON.stringify([assembly, bar, sorted(owners)]);
  const expected = doc.assemblies.flatMap(a => frameBarsInAssembly(a).map(b => key(a.id, b.id, b.ownerElementIds)));
  const bars = scene.bars.filter(b => b.ownerScope === 'frame');
  expect(bars.map(b => key(b.assemblyId, b.barId, b.elementIds)).sort(), 'document bars and owners reach the scene').toEqual(expected.sort());
  const withMain = new Set(bars.filter(b => b.role === 'longitudinal').flatMap(b => b.elementIds));
  const bare = new Set(scene.unreinforcedMembers);
  expect(sorted(frameIds.filter(id => !withMain.has(id))), 'frames without main steel are named bare').toEqual(sorted([...bare]));
}

export function expectEveryFrameMemberAccounted(w: WorkspaceScene, turned: readonly number[] = []): void {
  const { doc, scene, outcomes } = w;
  const frameSolids = scene.solids.filter((s) => s.kind === 'beam' || s.kind === 'column');
  const beams = new Set(frameSolids.filter((s) => s.kind === 'beam').flatMap((s) => s.elementIds));
  expect(beams.size, 'the scene draws the beams').toBeGreaterThan(100);
  const frameBars = scene.bars.filter((b) => b.ownerScope === 'frame');
  const inScene = new Set(frameBars.flatMap((b) => b.elementIds));
  expectFrameProjection(w.frameIds, doc, scene);
  const bare = new Set(scene.unreinforcedMembers);
  for (const id of turned.length ? scene.provisionalMembers : []) expect(turned, `member ${id} was turned`).toContain(id);
  if (!turned.length) expect(scene.provisionalMembers).toEqual([]);
  let armed = 0;
  for (const id of frameSolids.flatMap((s) => s.elementIds)) {
    if (!bare.has(id)) {
      expect(inScene.has(id), `member ${id} is drawn with steel`).toBe(true);
      armed += 1;
      continue;
    }
    const o = outcomes.get(id);
    expect(o?.outcome, `member ${id} has an outcome`).toBeDefined();
    expect(['VERIFIED', 'PROVISIONAL_BIAXIAL'], `member ${id}`).not.toContain(o!.outcome);
    expect((o!.limiting ?? []).length > 0 || !!o!.reasonKey, `member ${id} states a reason`).toBe(true);
    expect(scene.provisionalMembers, `member ${id}`).not.toContain(id);
    expect(frameBars.some((b) => b.elementIds.includes(id) && b.role === 'transverse'
      && b.piece !== 'jointTie' && b.piece !== 'jointCrosstie'), `member ${id} has no cage either`).toBe(false);
  }
  expect(armed, 'some frame members are armed').toBeGreaterThan(0);
}

export const GALLERY_REFUSED_BEAM_IDS = [
  88, 91, 109, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123,
  124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138,
  139, 140, 141, 142, 143, 144, 145, 146, 147, 150, 156, 168, 170, 172, 173,
  174, 175, 176, 177, 178, 179, 180, 181, 182, 183, 184, 185, 186, 187, 188,
  189, 190, 191, 192, 193, 194, 195, 196, 198, 199, 200, 201, 202, 203, 205,
  206, 213, 214, 216, 217, 218, 219, 220, 221, 222, 223, 226, 230, 234, 235,
  236, 237, 238, 239, 240, 241, 242, 243, 244, 246, 247, 248, 250, 251, 252,
];

export function frameBarsInAssembly(assembly: DocumentAssembly) {
  const familyBars = new Set(assembly.families.flatMap(family => family.barIds));
  return assembly.bars.filter(bar => !familyBars.has(bar.id));
}

/**
 * One turn of the worker's event loop, between long synchronous stages.
 *
 * Vitest's worker reports progress to the coordinator over an RPC whose reply has 60 s to
 * arrive (birpc's default; vitest 3 does not expose it). The reply is a message, and a
 * worker that stays inside synchronous code never reads it: when the code returns, the
 * expired timer runs before the message does, and the run ends in
 * `[vitest-worker]: Timeout calling "onTaskUpdate"` with every assertion passed. The design
 * chain on a whole building is 20–45 s of synchronous work here and more on a CI runner.
 *
 * `setImmediate`, not `setTimeout(0)`: a timer continues in the timers phase, before the
 * loop reaches the poll phase where the message is read; an immediate runs after it.
 */
export function turn(): Promise<void> {
  return yieldToEventLoop();
}

export async function detailWorkspaceScene(): Promise<void> {
  await turn();
  const autoGenerate = detailingStore.autoGenerate;
  detailingStore.setAutoGenerate(false);
  try {
    const run = await runWithWorkerYields(designRunStore.designAllStages({ maxRunMs: 180_000 }));
    expect(run.ok, run.reasonKey).toBe(true);
  } finally {
    detailingStore.setAutoGenerate(autoGenerate);
  }
  expect(verificationStore.runSummary?.aborted, 'the integration design ran to completion').toBe(false);
  await turn();
  expect(detailingStore.generate({ verifierId: 'cirsoc201.provided.v2.2025' }), detailingStore.lastError ?? 'frame detailing').toBeTruthy();
  await turn();
  detailingStore.generateFloors({ verifierId: 'cirsoc201.provided.v2.2025' });
  await turn();
}

async function compute(example: string, variant?: Variant): Promise<WorkspaceScene> {
  modelStore.clear();
  resultsStore.clear();
  detailingStore.clear();
  designRunStore.resetMarks();
  verificationStore.clear();

  await modelStore.loadExample(example);
  const frameIds = loadedFrameIds();
  expect(isSolverReady(), 'real WASM solver, not the Vite stub').toBe(true);
  if (variant) applyVariant(variant);
  // The reading of the beams' role in the lateral system these suites were written under, and their covers.
  stateSuiteLateral();
  stateSuiteCovers();

  const solved = await modelStore.solveCombinations3DParallel(true, false, true);
  expect(typeof solved, 'the solver returned results rather than an error string')
    .not.toBe('string');
  const r = solved as { perCase: never; perCombo: never; envelope: never };
  resultsStore.setCombinationResults3D(r.perCase, r.perCombo, r.envelope);

  await detailWorkspaceScene();

  const doc = detailingStore.buildDocument({ author: 'bench', at: '2026-08-09T00:00:00Z' });
  expect(doc, 'the chain produced a document').toBeTruthy();

  const { members } = membersFromModel({
    elementIds: [...modelStore.model.elements.keys()],
    nodes: [...modelStore.model.nodes.values()],
    elements: [...modelStore.model.elements.values()],
    sections: [...modelStore.model.sections.values()],
  });

  const outcomes = new Map<number, DesignOutcomeSummary>();
  for (const id of modelStore.model.elements.keys()) {
    const o = verificationStore.outcomeFor(id);
    const v = verificationStore.providedFor(id);
    if (!o && !v) continue;
    outcomes.set(id, {
      outcome: o?.outcome,
      verificationStatus: v?.overallStatus,
      // Threaded exactly as `RebarWorkspace` threads it. Omitting it here made the helper's
      // join easier than the app's and hid a real difference: a proposal's steel FAILS the
      // authoritative verifier, so a test that never supplied the verification status could
      // not see the app reporting FAILED where the screen shows PROVISIONAL.
      verificationLimiting: (v?.checks ?? [])
        .filter((c) => c.status === 'fail')
        .flatMap((c) => (c.limiting ? [String(c.limiting)] : [])),
      limiting: o?.limiting ?? [],
      reasonKey: o?.reasons?.[0]?.key,
      secondaryRatio: o?.axes?.secondaryRatio,
    });
  }

  await turn();
  return { doc: doc!, scene: buildSceneModel(doc!, { members }), outcomes, frameIds };
}

const cache = new Map<string, Promise<WorkspaceScene>>();

/**
 * The workspace's inputs for one committed example, once per file.
 *
 * Keyed by example name so a file may ask for both the small control and the 7-storey building
 * without paying for either twice. The promise itself is cached, so two concurrent callers
 * share one run rather than racing two.
 */
export function workspaceScene(example: string, variant?: Variant): Promise<WorkspaceScene> {
  const key = variant ? `${example}:${JSON.stringify(variant)}` : example;
  const hit = cache.get(key);
  if (hit) return hit;
  const run = compute(example, variant);
  cache.set(key, run);
  return run;
}
