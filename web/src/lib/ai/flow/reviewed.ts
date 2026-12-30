import { designBasis } from '../../store/design-basis';
import { designFingerprint } from '../../store/design-fingerprint';
import { modelStore } from '../../store/model.svelte';
import type { ModelContext } from '../client';
import type { AiChatSession } from '../chat-session.svelte';

/** The model as a review read it, kept to correct from it whatever is edited after. */
export interface ReviewedModel {
  id: number;
  epoch: number;
  /** Its load and version, and the design data: what tells at no cost that nothing was touched. */
  on: string;
  print: string;
  /** The codes and design data it was checked with (`designBasis`). */
  basis: string;
  /** Edited while it was read: it holds some of before and some of after, so it is of no state of the model, even once the edit is undone. */
  mixed: boolean;
  snapshot: Record<string, unknown>;
  context: ModelContext;
  digest: string;
  /** The building's incidences then, as findings for the AI. */
  issues: string[];
}

/** The model on the canvas by its load and version; read inside a derived value, it follows every edit. */
export function modelKey(chat: AiChatSession): string {
  void modelStore.loadEpoch;
  void modelStore.modelVersion;
  const m = chat.mark;
  return `${m.epoch}|${m.version}`;
}

/** What a review holds for: the model, and the codes and design data it was checked with. */
export const reviewKey = (chat: AiChatSession): string => `${modelKey(chat)}|${designBasis()}`;

/** Whether the structure, or what it is checked with, is no longer the one reviewed: an edit undone, or one that only names or arranges, is no change. */
export const changedSince = (chat: AiChatSession, r: ReviewedModel): boolean => r.mixed || reviewKey(chat) !== r.on && (designBasis() !== r.basis || designFingerprint() !== r.print);

/** Half of its nodes where they were: the same project, not another one opened over it. */
function stillThere(r: ReviewedModel): boolean {
  const nodes = r.snapshot.nodes as Array<[number, { x: number; y: number; z?: number }]>;
  const same = nodes.filter(([id, n]) => { const now = modelStore.nodes.get(id); return now?.x === n.x && now.y === n.y && (now.z ?? 0) === (n.z ?? 0); });
  return same.length * 2 >= nodes.length;
}

/** An undo and a draft given up load a model as another project does; the review of this one stays, and is of the model as it is when that is what came back. */
export function reviewedAfterLoad(chat: AiChatSession): void {
  const r = chat.reviewed, { epoch } = chat.mark;
  if (!r || r.epoch === epoch || chat.pendingDraft) return;
  const back = !r.mixed && designFingerprint() === r.print;
  if (!back && !stillThere(r)) return;
  const on = back ? `${modelKey(chat)}|${r.basis}` : r.on;
  chat.reviewed = { ...r, epoch, on };
  if (!back) return;
  const m = chat.messages.find((x) => x.reviewId === r.id);
  if (m) m.reviewedOn = on;
  chat.toReview = false;
}
