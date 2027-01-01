import type { SheetNote } from '../../engine/architecture/architecture';
import { architecture } from '../../store/architecture';
import type { Building } from '../building';
import { commitArchitecture, currentBuilding, newId } from '../project';

const middle = (b: readonly number[]) => ({ x: (b[0]! + b[3]!) / 2, y: (b[1]! + b[4]!) / 2 });
/** Where a note points now: on its element, wherever that went; of an element no longer there, where it was. */
export function placeOfNote(n: SheetNote, b: Building): { x: number; y: number; lost: boolean } {
  const box = n.on && b.byUid.get(n.on.uid)?.box;
  return box ? { x: middle(box).x + n.on!.dx, y: middle(box).y + n.on!.dy, lost: false } : { x: n.x, y: n.y, lost: !!n.on };
}
export const notesOn = (drawing: string, b: Building): Array<{ x: number; y: number; text: string }> => (architecture().notes ?? []).filter((n) => n.drawing === drawing).map((n) => { const p = placeOfNote(n, b); return { x: p.x, y: p.y, text: n.text }; });
/** The notes whose element is no longer in the building. */
export const lostNotes = (b: Building): SheetNote[] => (architecture().notes ?? []).filter((n) => placeOfNote(n, b).lost);

/** The smallest element of the level's plan under a point. */
function under(b: Building, levelId: string, x: number, y: number) {
  const area = (box: readonly number[]) => (box[3]! - box[0]!) * (box[4]! - box[1]!);
  return b.elements.filter((e) => e.levelId === levelId && e.box && !['room', 'floor', 'ceiling', 'roof', 'slab'].includes(e.kind) && e.box[0] <= x && e.box[3] >= x && e.box[1] <= y && e.box[4] >= y).sort((p, q) => area(p.box!) - area(q.box!))[0];
}

export function addNote(drawing: string, at: { x: number; y: number }, text: string): string | null {
  const said = text.trim(), b = currentBuilding();
  if (!said) return null;
  const e = drawing.startsWith('plan:') ? under(b, drawing.slice(5), at.x, at.y) : undefined, id = newId('n');
  commitArchitecture({ notes: [...(architecture().notes ?? []), { id, drawing, x: at.x, y: at.y, text: said, ...(e ? { on: { uid: e.uid, dx: at.x - middle(e.box!).x, dy: at.y - middle(e.box!).y } } : {}) }] });
  return id;
}
export const editNote = (id: string, text: string): void => commitArchitecture({ notes: (architecture().notes ?? []).flatMap((n) => (n.id !== id ? [n] : text.trim() ? [{ ...n, text: text.trim() }] : [])) });
export const removeNote = (id: string): void => editNote(id, '');
