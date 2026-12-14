/**
 * The plan reading of the open project, with its own undo: kept out of the model's history, so a
 * page image in it never rides along with every model snapshot. Saved in the project file and in
 * each tab's state.
 */
import type { PlanReading } from './types';

const MAX_UNDO = 50;

let reading = $state<PlanReading | null>(null);
let open = $state(false);
let sheetId = $state<string | null>(null);
let selection = $state<string[]>([]);
let past: PlanReading[] = [];
let future: PlanReading[] = [];
let revision = $state(0);

export const planReading = {
  get reading() { return reading; },
  get open() { return open; },
  set open(v: boolean) { open = v; },
  get sheetId() { return sheetId ?? reading?.sheets[0]?.id ?? null; },
  set sheetId(v: string | null) { sheetId = v; selection = []; },
  get sheet() { const id = this.sheetId; return reading?.sheets.find((s) => s.id === id) ?? null; },
  get selection() { return selection; },
  select(ids: string[]) { selection = ids; },
  get canUndo() { void revision; return past.length > 0; },
  get canRedo() { void revision; return future.length > 0; },

  /** A new reading, replacing the one there was, without undo. */
  start(r: PlanReading) {
    reading = r;
    past = [];
    future = [];
    sheetId = r.sheets[0]?.id ?? null;
    selection = [];
    revision++;
  },
  /** One step of editing, undoable. */
  apply(next: PlanReading) {
    if (!reading || next === reading) return;
    past = [...past.slice(-(MAX_UNDO - 1)), reading];
    future = [];
    reading = next;
    revision++;
  },
  undo() {
    const prev = past.at(-1);
    if (!prev || !reading) return;
    future = [reading, ...future];
    past = past.slice(0, -1);
    reading = prev;
    revision++;
  },
  redo() {
    const next = future[0];
    if (!next || !reading) return;
    past = [...past, reading];
    future = future.slice(1);
    reading = next;
    revision++;
  },
  clear() {
    reading = null;
    open = false;
    past = [];
    future = [];
    selection = [];
    sheetId = null;
    revision++;
  },
  capture(): PlanReading | null {
    return reading ? ($state.snapshot(reading) as PlanReading) : null;
  },
  restore(r: PlanReading | null | undefined) {
    if (r && r.version === 1 && Array.isArray(r.sheets)) this.start(r);
    else this.clear();
  },
};
