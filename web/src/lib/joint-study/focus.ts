/**
 * The parts of a joint's model that belong to one of its connections: its own plates and bolts,
 * the walls of the member it holds and every weld that touches either. Drawn in full while the
 * rest is drawn faint, so the connection being edited is the one seen.
 */
import { heldBy, type Connection } from './connections';

const pieces = (id: string) => id.split(/[>#@]/).filter(Boolean);

export function connectionParts(c: Connection, alone: boolean): (id: string) => boolean {
  const held = heldBy(c);
  const own = (piece: string) => (alone ? !/^m\d+(\/|$)/.test(piece) : piece.endsWith(`~${c.member}`)) || held.some((m) => piece === `m${m}` || piece.startsWith(`m${m}/`));
  return (id) => pieces(id).some(own);
}
