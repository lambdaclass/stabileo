import type { DrawPlane } from '../../geometry/plane-projection';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import type { ToolCall } from '../conversation';
import { checkRequest, type RequestCheck } from './compare';

export interface HeldRequestCheck extends RequestCheck { plane: DrawPlane; selfWeight: boolean }

/** Reads the model on the canvas: the caller has just drafted it from the answer to this message. */
export function requestCheckOfDraft(typed: string, call: ToolCall | null | undefined): HeldRequestCheck | null {
  if (!__PUBLIC_FEATURES__.aiRequestCheck || uiStore.is3DWorkspace || uiStore.analysisPlane2D === undefined) return null;
  const plane = uiStore.drawPlane2D, selfWeight = uiStore.includeSelfWeight;
  const check = checkRequest(typed, call, () => modelStore.snapshot() as unknown as Record<string, unknown>, plane, { selfWeight });
  return check && { ...check, plane, selfWeight };
}

/** Says nothing of the model itself: the caller answers for its being the one drafted. */
export function requestCheckStands(held: HeldRequestCheck | null | undefined): held is HeldRequestCheck {
  return !!held && !uiStore.is3DWorkspace && uiStore.drawPlane2D === held.plane && uiStore.includeSelfWeight === held.selfWeight;
}
