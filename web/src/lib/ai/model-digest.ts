import { resultsStore } from '../store/results.svelte';
import { modelStore } from '../store/model.svelte';
import { buildingIssues, type BuildingIssue } from '../model/building/review';
import { callsForChange, type SeniorReview } from '../review/senior-review';
import { tp } from '../i18n';
import { resultsDigest, type DigestInput, type Pointed } from './feedback';
import { reactionsByCase, viewedLine, viewedResults } from './results-view';

/** The building's incidences that call for a change, worded as the Building panel lists them. */
export function issueLines(issues: readonly BuildingIssue[]): Pointed[] {
  return issues.filter((i) => i.severity !== 'info').map((i) => ({
    text: `${tp(`building.review.${i.kind}`, { name: i.name ?? '', slab: i.slab ?? '', n: i.n ?? 0 })}${i.level ? ` (${i.level.name})` : ''}`,
    elementIds: i.elements,
  }));
}

function buildingIssuesSafe(): BuildingIssue[] {
  if (modelStore.model.groups.size === 0) return [];
  try { return buildingIssues(); } catch { return []; }
}

/** The results on hand as the AI is told of them. */
export function resultsRead(): DigestInput {
  const r3 = resultsStore.results3D, r2 = resultsStore.results;
  const input: DigestInput = {};
  const viewed = viewedResults();
  // Cases that never act together added up are no state: the sum's own figures are left out, each case's are given.
  const noState = viewed?.kind === 'sum' && viewed.together === false;
  if (viewed) {
    input.view = viewedLine(viewed);
    if (viewed.kind === 'sum') input.byCase = reactionsByCase();
  }
  if (!noState && r3) {
    input.displacements = r3.displacements;
    input.reactions = r3.reactions;
  } else if (!noState && r2) {
    input.displacements = r2.displacements.map((d) => ({ nodeId: d.nodeId, ux: d.ux, uz: d.uz }));
    input.reactions = r2.reactions.map((r) => ({ nodeId: r.nodeId, fx: r.rx, fz: r.rz }));
  }
  return input;
}

/** What the AI is told of the model on the canvas and its results: numbers with the ids they are about, capped in size. */
export function modelDigest(review?: SeniorReview | null, withFailing = true, input = resultsRead()): string {
  const failing: Pointed[] = [];
  if (review) {
    input.utilization = review.utilization ?? null;
    input.steelSheet = review.steelSheet ?? null;
    input.deflection = review.deflection ?? null;
    input.steelKg = review.steelKg;
    input.planAreaM2 = review.planAreaM2;
    if (withFailing) for (const i of review.items.filter(callsForChange)) failing.push({ text: i.detail ? `${i.title} (${i.detail})` : i.title, elementIds: i.elementIds, nodeIds: i.nodeIds });
  }
  if (withFailing) failing.push(...issueLines(buildingIssuesSafe()));
  if (failing.length) input.failing = failing;
  return resultsDigest(input);
}

/** The building's incidences of a draft not yet solved, as lines for a correction. */
export function draftIssueLines(): Pointed[] {
  return issueLines(buildingIssuesSafe());
}
