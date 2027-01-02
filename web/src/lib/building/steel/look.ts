import { Color } from 'three';
import type { FabBar } from './fab';
import type { Rgb, SteelLook } from './mesh';
import type { JointState, SteelJoint } from './types';

const rgb = (hex: number): Rgb => { const c = new Color(hex); return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)]; };
export const STATE_COLOUR: Record<JointState, number> = { holds: 0x2e9e6b, over: 0xd63a2f, unresolved: 0xe09a1f, unread: 0x8fa3b5, unchecked: 0x8fa3b5, open: 0xe09a1f };
const ROLE = { column: 0x5b8fc4, beam: 0x7fadd6, brace: 0xa9bccb, laid: 0xc9d3da }, PLATE = 0xe8b04a, CHOSEN = 0xe5482a;

/** What colour each part is painted: by what it is, or by how its joint stands. */
export function steelLook(o: { colours: 'part' | 'state'; picked: string; laid: ReadonlySet<string> }): SteelLook {
  const chosen = rgb(CHOSEN), plain = rgb(0xc3ced7), plate = rgb(PLATE), role = { column: rgb(ROLE.column), beam: rgb(ROLE.beam), brace: rgb(ROLE.brace), laid: rgb(ROLE.laid) };
  const state = Object.fromEntries(Object.entries(STATE_COLOUR).map(([k, v]) => [k, rgb(v)])) as Record<JointState, Rgb>;
  return {
    bar: (b: FabBar) => (b.id === o.picked ? chosen : o.colours === 'state' ? plain : o.laid.has(b.id) ? role.laid : role[b.role]),
    joint: (j: SteelJoint) => (j.id === o.picked ? chosen : o.colours === 'state' ? state[j.state] : plate),
  };
}
export const ALL = (): boolean => true;
