import type { LlmRequest } from './providers/types';

/** What a request to the Stabileo service is for, as the backend's cost report groups it (`AiRequest.operations`). */
export type AiOperation =
  | 'chat'
  | 'build_shed'
  | 'build_footbridge'
  | 'build_building'
  | 'edit_model'
  | 'read_dxf'
  | 'read_pdf'
  | 'read_image'
  | 'engineering_review'
  | 'compare_alternatives'
  | 'explain_results'
  | 'other';

const SESSION_KEY = 'stabileo.ai.workSession';

/**
 * The operation of a request: the one its caller named, else one read from its shape alone (images
 * attached, a structured answer, tools offered). The text of the request is never read.
 */
export function operationOf(req: LlmRequest): AiOperation {
  if (req.operation) return req.operation;
  const last = req.messages.at(-1);
  if (last?.images?.length) return 'read_image';
  if (req.json) return 'other';
  if (req.tools?.length) return 'edit_model';
  return 'chat';
}

/** One id per browser tab, so a working session's calls can be added up; it says nothing about the person. */
export function workSessionId(storage: Storage | undefined = globalThis.sessionStorage): string {
  try {
    const kept = storage?.getItem(SESSION_KEY);
    if (kept) return kept;
    const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    storage?.setItem(SESSION_KEY, id);
    return id;
  } catch {
    return 'unavailable';
  }
}

/** The headers the Stabileo service reads for its cost report: labels and ids only. */
export function serviceHeaders(req: LlmRequest, attempt = 0): Record<string, string> {
  return {
    'X-Stabileo-AI-Operation': operationOf(req),
    'X-Stabileo-AI-Session': workSessionId(),
    'X-Stabileo-AI-Attempt': String(attempt),
    ...(req.reservation ? { 'X-Stabileo-AI-Reservation': req.reservation.id, 'X-Stabileo-AI-Step': req.reservation.step } : {}),
  };
}
