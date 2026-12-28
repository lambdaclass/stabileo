import type { SolverInput } from '../../../../lib/engine/types';
import type { EditorOptions } from '../../share';
import type { Section, Steel } from './catalog';

type Encode = typeof import('../../share').editorUrl;

const GRAVITY = 9.80665;

export function profileOf(s: Section): NonNullable<EditorOptions['sections']> extends ReadonlyMap<number, infer V> ? V : never {
  if (s.form === 'beam') return { name: s.name, shape: 'I', h: s.h, b: s.b, tw: s.web, tf: s.t, iy: 2 * s.t * s.b ** 3 / 12 };
  return { name: s.name, shape: s.form === 'round' ? 'CHS' : 'RHS', h: s.h, b: s.b, t: s.t, iy: s.i, j: s.form === 'round' ? 2 * s.i : s.t * (s.h - s.t) ** 3 };
}

/** The unit weight, kN/m³, with which the area of `s` weighs what its catalogue says. */
export const steelOf = (steel: Steel, s: Pick<Section, 'mass' | 'a'>) => ({ name: steel.grade, rho: s.mass / s.a * GRAVITY / 1000, fy: steel.fy, fu: steel.fu });

let encode = $state.raw<Encode | null>(null);
let asked = false;

/** The address that opens a model in the editor; null until the encoder has loaded, and in a page that is not in a browser. */
export function editorLink(model: SolverInput, name: string, options: EditorOptions): string | null {
  if (!asked && typeof window !== 'undefined') { asked = true; queueMicrotask(() => void import('../../share').then(m => { encode = m.editorUrl; }, () => { asked = false; })); }
  return encode?.(model, name, options) ?? null;
}
