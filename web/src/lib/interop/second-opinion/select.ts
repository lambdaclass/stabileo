import type { InteropLink } from '../link';
import type { Difference } from './compare';

/** What a difference is about, in the model on screen: the node, or the member's pieces; null for a period or a story. */
export function targetOf(d: Pick<Difference, 'family' | 'item'>, link: Pick<InteropLink, 'nodes' | 'members'>): { nodes: number[] } | { elements: number[] } | null {
  if (d.family === 'reactions' || d.family === 'displacements') {
    const id = link.nodes[d.item];
    return id === undefined ? null : { nodes: [id] };
  }
  if (d.family !== 'forces') return null;
  const member = d.item.replace(/ @ [-\d.]+\+?$/, '');
  const own = link.members[member];
  if (own !== undefined) return { elements: [own] };
  const pieces = Object.entries(link.members).filter(([ext]) => ext.startsWith(`${member}#`) && /^\d+$/.test(ext.slice(member.length + 1))).map(([, id]) => id);
  return pieces.length ? { elements: pieces } : null;
}
