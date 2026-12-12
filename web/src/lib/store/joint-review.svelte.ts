import { findJoints, type JointFinding } from '../model/joints/find';
import { fixJoints, type JointFixReport, type StairChoice } from '../model/joints/apply';
import { modelStore } from './model.svelte';

const NEVER_ASK = 'stabileo.joints.neverAsk';
/** How long the view takes to mark the joints found, so the pass is seen going over the model, ms. */
const SWEEP_MS = 900;

function readNeverAsk(): boolean {
  try { return localStorage.getItem(NEVER_ASK) === '1'; } catch { return false; }
}

/**
 * The review of the model's joints: what a pass found, what the user set aside, what is ticked to
 * be fixed together, and how a stair resting on a slab is to be fixed. Nothing here changes the
 * model but `fixJointsNow`, and only for the joints it is given.
 */
export const jointReview = $state({
  findings: [] as JointFinding[],
  ran: false,
  /** 0 to 1 while a pass sweeps the view; null otherwise. */
  sweep: null as number | null,
  dismissed: [] as string[],
  ticked: [] as string[],
  stairs: {} as Record<string, StairChoice>,
  hovered: null as string | null,
  marks: true,
  /** The joints just fixed, flashed in the view a moment. */
  fixed: [] as Array<{ key: string; at: { x: number; y: number; z: number } }>,
  report: null as JointFixReport | null,
  prompt: 'closed' as 'closed' | 'ask' | 'sweeping' | 'done',
  asked: false,
  neverAsk: readNeverAsk(),
  version: -1,
  project: -1,
});

/** A review belongs to one project: another one opened starts from nothing set aside or asked. */
function sameProject(): void {
  if (jointReview.project === modelStore.projectEpoch) return;
  resetJointReview();
  jointReview.project = modelStore.projectEpoch;
}

export const pendingJoints = (): JointFinding[] => jointReview.findings.filter((f) => !jointReview.dismissed.includes(f.key));
export const recommendedJoints = (): JointFinding[] => pendingJoints().filter((f) => f.recommended && !f.blocked);

/** The joints found again on the model as it stands, keeping what was set aside and ticked that is still there. */
export function refreshJoints(): void {
  sameProject();
  const found = findJoints();
  const keys = new Set(found.map((f) => f.key));
  jointReview.findings = found;
  jointReview.ticked = jointReview.ticked.filter((k) => keys.has(k));
  jointReview.version = modelStore.modelVersion;
}

let sweepFrame = 0;

/** A pass over the model's joints; with `sweep`, the view marks them over SWEEP_MS, in plan order, as it goes. */
export async function runJointReview(o: { sweep?: boolean } = {}): Promise<JointFinding[]> {
  refreshJoints();
  jointReview.ran = true;
  jointReview.report = null;
  if (!o.sweep || typeof requestAnimationFrame === 'undefined') { jointReview.sweep = null; return jointReview.findings; }
  cancelAnimationFrame(sweepFrame);
  jointReview.sweep = 0;
  await new Promise<void>((done) => {
    const start = performance.now();
    const step = (now: number) => {
      jointReview.sweep = Math.min(1, (now - start) / SWEEP_MS);
      if (jointReview.sweep < 1) sweepFrame = requestAnimationFrame(step);
      else { jointReview.sweep = null; done(); }
    };
    sweepFrame = requestAnimationFrame(step);
  });
  return jointReview.findings;
}

/** The given joints made, as one undo step; the rest found again, and the ones made flashed in the view. */
export function fixJointsNow(keys: readonly string[]): JointFixReport {
  const chosen = jointReview.findings.filter((f) => keys.includes(f.key) && !jointReview.dismissed.includes(f.key));
  const report = fixJoints(chosen, new Map(Object.entries(jointReview.stairs)));
  const made = new Set(report.fixed);
  jointReview.fixed = chosen.filter((f) => made.has(f.key)).map((f) => ({ key: f.key, at: f.at }));
  jointReview.report = report;
  refreshJoints();
  setTimeout(() => { jointReview.fixed = []; }, 1600);
  return report;
}

export function dismissJoint(key: string): void {
  if (!jointReview.dismissed.includes(key)) jointReview.dismissed = [...jointReview.dismissed, key];
  jointReview.ticked = jointReview.ticked.filter((k) => k !== key);
}

export function restoreJoint(key: string): void {
  jointReview.dismissed = jointReview.dismissed.filter((k) => k !== key);
}

export function toggleTicked(key: string): void {
  jointReview.ticked = jointReview.ticked.includes(key) ? jointReview.ticked.filter((k) => k !== key) : [...jointReview.ticked, key];
}

/**
 * After a solve in PRO: once a session, and only when there is something to look at, the question
 * whether to go over the joints. Answered «not now» or never to be asked, it is not asked again.
 */
export function offerJointReview(): void {
  sameProject();
  if (jointReview.asked || jointReview.neverAsk || jointReview.prompt !== 'closed') return;
  const found = findJoints();
  if (!found.length) return;
  jointReview.asked = true;
  jointReview.prompt = 'ask';
}

export async function acceptJointReview(): Promise<void> {
  jointReview.prompt = 'sweeping';
  jointReview.marks = true;
  await runJointReview({ sweep: true });
  jointReview.prompt = 'done';
}

export function closeJointPrompt(never = false): void {
  jointReview.prompt = 'closed';
  if (!never) return;
  jointReview.neverAsk = true;
  try { localStorage.setItem(NEVER_ASK, '1'); } catch { /* the choice holds for the session */ }
}

export function resetJointReview(): void {
  if (typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(sweepFrame);
  Object.assign(jointReview, { findings: [], ran: false, sweep: null, dismissed: [], ticked: [], stairs: {}, hovered: null, fixed: [], report: null, prompt: 'closed', asked: false, version: -1 });
}
