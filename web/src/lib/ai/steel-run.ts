/**
 * The AI panel's runs on the steel sheet, read so that a card takes only the result of the run it
 * started, on the model it started on. The sheet store keeps its last sheet and its last correction
 * across runs; a run that was cancelled, refused, stopped or never started leaves them as they were,
 * so a result is taken only when the run replaced it.
 */
import { combinationsHold } from '../store/combination-gaps.svelte';
import type { SteelSheet } from '../steel-sheets/sheet';
import type { FixRun } from '../steel-sheets/fix';

/** What the panel reads of the steel sheet store. */
export interface SheetPort {
  readonly sheet: SteelSheet | null;
  readonly fix: FixRun | null;
  readonly outOfDate: boolean;
  readonly declined: boolean;
  readonly error: string | null;
  /** Another run holds the sheet: a new one is not started. */
  readonly busy: boolean;
  verify(): Promise<void>;
  correctFailing(): Promise<void>;
}

export type SheetOutcome<T> =
  | { kind: 'done'; value: T }
  /** Cancelled: nothing of this run to read (what a correction changed before stays, as one undo step). */
  | { kind: 'cancelled' }
  /** Not started: another run held the sheet. */
  | { kind: 'busy' }
  | { kind: 'failed'; error: string }
  /** The card, the chat or the model it was started on is gone: its result is no one's. */
  | { kind: 'stale' };

/** Check every member with the sheet; the sheet it read, only if this run read it on the model still on screen. */
export async function verifySteelRun(port: SheetPort, still: () => boolean): Promise<SheetOutcome<SteelSheet>> {
  if (port.busy) return { kind: 'busy' };
  const before = port.sheet;
  await port.verify();
  if (!still()) return { kind: 'stale' };
  const sheet = port.sheet;
  if (sheet && sheet !== before && !port.outOfDate) return { kind: 'done', value: sheet };
  if (port.error) return { kind: 'failed', error: port.error };
  return { kind: 'cancelled' };
}

/**
 * Correct the failing groups with the sheet, round after round; the correction this run made, only
 * if it made one. A run stopped after changing profiles keeps them as one undo step and says so.
 */
export async function correctSteelRun(port: SheetPort, still: () => boolean, change: () => Promise<void> = () => port.correctFailing()): Promise<SheetOutcome<FixRun>> {
  if (port.busy) return { kind: 'busy' };
  const before = port.fix;
  await change();
  if (!still()) return { kind: 'stale' };
  const fix = port.fix;
  if (fix && fix !== before) return fix.stopped === 'solveFailed' ? { kind: 'failed', error: port.error ?? 'steelSheet.error.solveFailed' } : { kind: 'done', value: fix };
  if (port.error && port.error !== 'steelSheet.error.stopped') return { kind: 'failed', error: port.error };
  return { kind: 'cancelled' };
}

/** How a correction ended, for the panel: nothing fails but members are held back (second order, data) is neither «every profile verifies» nor «no members to check». */
export function correctionSaid(stopped: FixRun['stopped'], pending: number): { key: string; tone: 'success' | 'warning' } {
  if (pending > 0 && (stopped === 'verified' || stopped === 'nothingChecked')) return { key: 'ai.steel.fix.verifiedPending', tone: 'warning' };
  if (stopped === 'verified' && combinationsHold()) return { key: 'ai.steel.fix.held', tone: 'warning' };
  return { key: `ai.steel.fix.${stopped}`, tone: stopped === 'verified' ? 'success' : 'warning' };
}
