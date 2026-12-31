/**
 * When the autosave actually runs.
 *
 * ── Why a 30-second timer is not enough ────────────────────────────
 *
 * The old autosave fired on a `setInterval` and nowhere else. That is a defensible design for
 * a model somebody is editing node by node — at most half a minute of typing is at risk. It is
 * indefensible for the operations this branch added, because each of them is a single click
 * that produces minutes of computed work: `Calcular`, `Diseñar`, `Diseñar pisos`,
 * `Generar detallado`. Losing one of those is not losing thirty seconds of typing, it is
 * losing the run.
 *
 * So the timer stays as the floor, and every operation that produces expensive state asks for
 * a save when it finishes. `requestAutosave` is that ask.
 *
 * ── Coalescing, and why it is not a debounce ───────────────────────
 *
 * Writes must not overlap: two in-flight writes race for the revision counter, and the loser
 * silently retires the winner's record. A debounce would fix that by DELAYING work, which is
 * the wrong trade for a save. This coalesces instead — a request that arrives while a write is
 * in flight is remembered, and one more write runs when that one lands. The state finally
 * stored is therefore always at least as new as the newest request, and never older.
 *
 * Nothing here decides whether a save succeeded. That is `saveAutosave`'s job, and it reports
 * failure to the user itself; this module only records the outcome so a panel or a test can
 * read it back.
 */

import { onlyStarts } from '../model/project-setup';
import { projectStart } from './project-start';
import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { saveAutosave } from './file';
import type { AutosaveWriteResult } from './autosave-db';
import { saveStatus } from './save-status.svelte';
import { examLock } from './exam-lock.svelte';
import { meshProgress, whenMeshEnds } from './mesh-progress.svelte';

/** What prompted a save. Recorded so "when did this last save?" has a real answer. */
export type AutosaveReason =
  | 'timer'
  | 'solve'
  | 'design'
  | 'floorDesign'
  | 'detailing'
  | 'viewer'
  | 'restore'
  | 'manual';

export interface AutosaveOutcome {
  reason: AutosaveReason;
  at: string;
  ok: boolean;
  backend: AutosaveWriteResult['backend'];
  revision: number | null;
  failureKind: string | null;
}

let inFlight: Promise<AutosaveWriteResult | null> | null = null;
let pendingReason: AutosaveReason | null = null;
let afterMesh: { reason: AutosaveReason; saved: Promise<AutosaveWriteResult | null> } | null = null;
let last: AutosaveOutcome | null = null;

/** The most recent write attempt, successful or not. Null before the first one. */
export function lastAutosaveOutcome(): AutosaveOutcome | null {
  return last;
}

/** Test seam: forget the recorded outcome and any coalesced request. */
export function resetAutosaveService(): void {
  inFlight = null;
  pendingReason = null;
  afterMesh = null;
  last = null;
  saveStatus.reset();
}

/**
 * Ask for an autosave.
 *
 * Resolves to `null` when there was nothing worth saving — an empty model. Never overwrites a
 * stored project with an empty one: the single autosave slot is shared across modes, and an
 * empty write would destroy a pending save whose restore banner the current mode is hiding.
 */
function statesProjectData(): boolean {
  const m = modelStore.model as unknown as Record<string, unknown>;
  return !onlyStarts(modelStore.model.projectInfo, projectStart())
    || ['grid', 'analysis', 'deflectionLimits', 'dynamics', 'notes', 'underlays', 'designData'].some((k) => m[k] !== undefined && m[k] !== null);
}

export function requestAutosave(reason: AutosaveReason): Promise<AutosaveWriteResult | null> {
  // An embedded or viewed link is someone else's model: it never takes the reader's autosave slot.
  if (uiStore.embedMode || uiStore.viewerMode || examLock.holdsWorkspace) return Promise.resolve(null);
  // A project with no nodes yet can still hold work: its grid and levels, its analysis rules, its
  // data. It is saved when it states any of that.
  if (modelStore.nodes.size === 0 && !statesProjectData()) return Promise.resolve(null);
  if (__PUBLIC_FEATURES__.proPlatesUnified && meshProgress.now) {
    if (afterMesh) { afterMesh.reason = reason; return afterMesh.saved; }
    const wait = { reason } as { reason: AutosaveReason; saved: Promise<AutosaveWriteResult | null> };
    wait.saved = new Promise((resolve, reject) => whenMeshEnds(() => {
      if (afterMesh !== wait) { resolve(null); return; }
      afterMesh = null;
      try { resolve(requestAutosave(wait.reason)); } catch (error) { reject(error); }
    }));
    afterMesh = wait;
    return wait.saved;
  }
  if (inFlight) {
    // Keep the newest reason: it is the one a reader wants to see attached to the record.
    pendingReason = reason;
    return inFlight;
  }
  inFlight = runOne(reason);
  return inFlight;
}

async function runOne(reason: AutosaveReason): Promise<AutosaveWriteResult | null> {
  const mark = saveStatus.begin();
  let result: AutosaveWriteResult | null = null;
  try {
    result = await saveAutosave();
    last = {
      reason,
      at: new Date().toISOString(),
      ok: result.ok,
      backend: result.backend,
      revision: result.revision,
      failureKind: result.failure?.kind ?? null,
    };
    return result;
  } finally {
    saveStatus.end(mark, result);
    inFlight = null;
    const queued = pendingReason;
    pendingReason = null;
    if (queued) void requestAutosave(queued);
  }
}

/** Await whatever write is in flight. Tests and teardown use this; the app does not. */
export function autosaveSettled(): Promise<unknown> {
  return inFlight ?? Promise.resolve(null);
}
