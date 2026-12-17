/**
 * The simple load card (`ProQuickLoadCard.svelte`): a kind, a direction and one value, read as the
 * full write form (`write-load.ts`) or the shell form (`shell-load-form.ts`) so the loads come out of
 * the same builders as the detailed card's.
 *
 * Gravity is a positive value acting downward, whatever axis the user calls vertical. Along X, Y or
 * Z the value is signed along that axis of the user's frame.
 */
import { blankWriteForm, type WriteForm } from './write-load';
import type { ShellLoadFields } from './shell-load-form';

export type QuickKind = 'node' | 'uniform' | 'point' | 'area';
export type QuickDir = 'gravity' | 'X' | 'Y' | 'Z';
type Axis = 'X' | 'Y' | 'Z';
type N = number | null;

export interface QuickInput {
  kind: QuickKind;
  dir: QuickDir;
  value: N;
  /** Point on a member: its distance from node I; null is mid-span. */
  at?: N;
}

/** The user's axis that points up, and whether it points up (+1) or down (−1) along the model's vertical. */
export interface Vertical { axis: Axis; sign: 1 | -1 }

/** The component of the user's frame and the signed value the input means. */
export function quickComponent(input: QuickInput, up: Vertical): { comp: 'x' | 'y' | 'z'; value: N } {
  if (input.dir === 'gravity') {
    return { comp: up.axis.toLowerCase() as 'x', value: input.value === null ? null : -up.sign * input.value };
  }
  return { comp: input.dir.toLowerCase() as 'x', value: input.value };
}

/** The kind whose loads a selection most likely wants: members, then nodes, then shells. */
export function quickKindFor(sel: { nodes: number; members: number; shells: number }): QuickKind {
  if (sel.members > 0) return 'uniform';
  if (sel.nodes > 0) return 'node';
  if (sel.shells > 0) return 'area';
  return 'uniform';
}


/** The write form for a load on nodes or members, in the user's frame. */
export function quickWriteForm(input: QuickInput, up: Vertical): WriteForm {
  const form = blankWriteForm();
  const { comp, value } = quickComponent(input, up);
  if (input.kind === 'node') {
    form.kind = 'nodal';
    form.f[`f${comp}`] = value;
  } else if (input.kind === 'uniform') {
    form.kind = 'distributed';
    form.frame = 'global';
    form.q[`${comp}I`] = value;
  } else {
    form.kind = 'point';
    form.pFrame = 'global';
    form.p[`p${comp}`] = value;
    form.pa = input.at ?? null;
  }
  return form;
}

/** The shell form for an area load: downward for gravity, else along a global axis. */
export function quickShellFields(input: QuickInput, vertical: Axis): ShellLoadFields {
  const gravity = input.dir === 'gravity';
  return {
    dirMode: gravity ? 'down' : 'global',
    dirAxis: gravity ? vertical : (input.dir as Axis),
    field: 'uniform',
    q: input.value,
    qc: '',
    va: { axis: vertical, c1: null, q1: null, c2: null, q2: null },
    partial: false,
    rect: { plane: 'XY', u1: null, v1: null, u2: null, v2: null },
    gamma: null,
    level: null,
    inside: { x: null, y: null, z: null },
    at: { x: null, y: null, z: null },
    pf: { fx: null, fy: null, fz: null },
  };
}
