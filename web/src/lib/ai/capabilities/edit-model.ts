import type { EditAids } from './changes/refs';
import { applyChanges, type EditDone } from './changes/apply';
import { AiActionError } from './limits';
import type { Json } from './snapshot-json';

export { editModelSchema } from './changes/schema';

export interface EditModelParams { changes: unknown[] }

export function applyModelEdit(snapshot: Json, p: EditModelParams, aids?: EditAids): EditDone {
  if (!p.changes.length) throw new AiActionError('edit_model needs changes');
  return applyChanges(snapshot, p.changes, aids);
}
