import { modelStore, uiStore } from '../../store';
import type { Kind } from '../capabilities/changes/kinds';
import { pickMembers, readWhere, type Where } from '../capabilities/changes/select';
import type { Json } from '../capabilities/snapshot-json';

/** What edit_model's where picks, read against the model on the canvas when the command runs. */
export const WHERE: Kind<Where> = { doc: 'where, as in edit_model', read: readWhere };
export const MEMBERS_OF: Kind<Where> = { doc: 'where of members, as in edit_model', read: readWhere };

export const snapshotNow = (): Json => modelStore.snapshot() as unknown as Json;
export const membersWhere = (where: unknown): number[] => pickMembers(snapshotNow(), where as Where, uiStore.is3DWorkspace);
