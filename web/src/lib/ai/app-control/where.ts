import { modelStore, uiStore } from '../../store';
import type { Kind } from '../capabilities/changes/kinds';
import { pickMembers, pickNodes, pickShells, readWhere, type Where } from '../capabilities/changes/select';
import type { Json } from '../capabilities/snapshot-json';

/** What edit_model's where picks, read against the model on the canvas when the command runs. */
export const WHERE: Kind<Where> = { doc: 'where, as in edit_model', read: readWhere };
export const MEMBERS_OF: Kind<Where> = { doc: 'where of members, as in edit_model', read: readWhere };

export const snapshotNow = (): Json => modelStore.snapshot() as unknown as Json;

/** What where picks as a selection: nodes when it is of them, else members and the shells no member's criterion leaves out. */
export function picked(w: Where): { members: number[]; nodes: number[]; quads: number[]; plates: number[] } {
  const snap = snapshotNow(), space = uiStore.is3DWorkspace;
  if (w.nodes !== undefined || w.supported !== undefined) return { members: [], nodes: pickNodes(snap, w), quads: [], plates: [] };
  const shells = !space || w.part !== undefined || w.section !== undefined || w.ids !== undefined ? [] : pickShells(snap, w);
  return { members: pickMembers(snap, w, space), nodes: [], quads: shells.filter((s) => s.key !== 'plates').map((s) => s.id), plates: shells.filter((s) => s.key === 'plates').map((s) => s.id) };
}
export const membersWhere = (where: unknown): number[] => pickMembers(snapshotNow(), where as Where, uiStore.is3DWorkspace);
