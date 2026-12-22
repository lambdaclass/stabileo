/**
 * Shells taken out for others in their place (a plate meshed again, a quad meshed in Model › Shells,
 * a stair's plate cut where a slab's node meets it): what names shells by id, as the desk's stairs
 * do, is told inside the same undo step. A module of its own so that the model's edits and the
 * plates' meshing can tell it without importing each other.
 */
type Listener = (before: readonly number[], after: readonly number[]) => void;
const listeners: Listener[] = [];

export function onShellsReplaced(fn: Listener): void { if (!listeners.includes(fn)) listeners.push(fn); }
export function noteShellsReplaced(before: readonly number[], after: readonly number[]): void { for (const fn of listeners) fn(before, after); }
