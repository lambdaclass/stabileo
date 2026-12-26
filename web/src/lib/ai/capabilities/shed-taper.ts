import { builtSpec } from '../../engine/generators/variable-pair';
import type { EmitOptions } from '../../engine/generators/emit';
import { platesOf } from '../../section/taper';
import { t, tp } from '../../i18n';
import { isPlainObject } from './actions';
import { AiActionError } from './limits';
import { profileCalled } from './profile-names';

/** The four plates of a welded I, m. */
export interface Plates { h: number; b: number; tw: number; tf: number }
export type TaperedRole = 'rafter' | 'column';
/** Each tapered role by its two ends: a rafter's at its supports and at midspan, a column's at its base and at its head. */
export type Varying = Partial<Record<TaperedRole, readonly [Plates, Plates]>>;

const DEPTHS: Readonly<Record<TaperedRole, readonly [string, string]>> = { rafter: ['h_ends', 'h_middle'], column: ['h_base', 'h_head'] };
/** How deep each end starts, against the rolled profile the app would start from: a portal's moments are at its knees. */
const START: Readonly<Record<TaperedRole, readonly [number, number]>> = { rafter: [1.3, 0.8], column: [0.8, 1.3] };
const WHERE: Readonly<Record<TaperedRole, string>> = { rafter: 'truss.taper', column: 'columns.taper' };

/** The thinnest plate taken, m: a millimetre. */
const THINNEST = 0.001;

const plate = (text: string) => ({ type: 'number', description: text });
const PLATE_DOC = { b: plate('Flange width, m'), tw: plate('Web thickness, m'), tf: plate('Flange thickness, m') };
export const RAFTER_TAPER_SCHEMA = {
  type: 'object',
  description: 'A solid-web rafter of variable depth, a welded I (kind: "rolledPortal"): deep at the columns and shallow at the ridge. {} takes starting plates from the rafter profile',
  properties: { h_ends: plate('Depth over the supports, m'), h_middle: plate('Depth at midspan, m'), ...PLATE_DOC },
};
export const COLUMN_TAPER_SCHEMA = {
  type: 'object',
  description: 'A solid steel column of variable depth, a welded I (kind: "solid"): shallow at the base and deep at the knee. {} takes starting plates from the column profile',
  properties: { h_base: plate('Depth at the base, m'), h_head: plate('Depth at the head, m'), ...PLATE_DOC },
};

/** Whether a call asks for a taper: an object, or true for the app's own. */
export const wantsTaper = (v: unknown): boolean => v === true || isPlainObject(v);

/** The two ends of a tapered role, from what the call gives and the plates of the profile it starts from for the rest. */
export function taperEnds(role: TaperedRole, given: unknown, profile: string): readonly [Plates, Plates] {
  const at = WHERE[role], o = isPlainObject(given) ? given : {}, keys = DEPTHS[role];
  const unknown = Object.keys(o).filter((k) => !keys.includes(k) && !(k in PLATE_DOC));
  if (unknown.length) throw new AiActionError(`${at} has no ${unknown.join(', ')}; it takes ${[...keys, ...Object.keys(PLATE_DOC)].join(', ')}, in metres`);
  const own = platesOf(profileCalled(profile)?.name ?? profile);
  if (!own || own.shapeType !== 'I-custom') throw new AiActionError(`${at} is a welded I, and ${profile} is not an I or an H; give profiles.${role} as one, or all of ${[...keys, 'b', 'tw', 'tf'].join(', ')}`);
  const read = (k: string, fallback: number): number => {
    const v = o[k];
    if (v === undefined || v === null) return fallback;
    if (typeof v !== 'number' || !(v >= THINNEST) || v > 5) throw new AiActionError(`${at}.${k} must be a length in metres, from ${THINNEST} to 5`);
    return v;
  };
  const cm = (v: number) => Math.round(v * 100) / 100, p = own.params as Record<keyof Plates, number>;
  const b = read('b', p.b), tw = read('tw', p.tw), tf = read('tf', p.tf);
  const ends = keys.map((k, i): Plates => ({ h: read(k, cm(p.h * START[role][i]!)), b, tw, tf }));
  for (const { h } of ends) if (!(h > 2 * tf && b > tw)) throw new AiActionError(`${at}: plates of h ${h}, b ${b}, tw ${tw} and tf ${tf} m do not make an I`);
  if (Math.abs(ends[0]!.h - ends[1]!.h) < 1e-6) throw new AiActionError(`${at}: ${keys.join(' and ')} are the same depth; for a constant section give profiles.${role}, or for one of plates build the shed and then give its ${role}s that section with edit_model (where: {part: "${role}"})`);
  return [ends[0]!, ends[1]!];
}

/** The generator's profiles with the tapered roles made of plates. */
export function withTapers(profiles: EmitOptions['profiles'], varying: Varying | undefined): Pick<EmitOptions, 'profiles' | 'variable'> {
  const made = Object.entries(varying ?? {}).map(([role, ends]) => [role, ends.map((p) => builtSpec('I-custom', { ...p }))] as const);
  return { profiles: { ...profiles, ...Object.fromEntries(made.map(([r, [a]]) => [r, a])) }, variable: Object.fromEntries(made.map(([r, [, b]]) => [r, b])) };
}

const mm = (v: number) => Math.round(v * 1e4) / 10;
/** A tapered role in words: its two depths and its plates. */
export const taperSaid = (role: TaperedRole, [a, z]: readonly [Plates, Plates]): string =>
  tp(`ai.as.taper.${role}`, { from: mm(a.h), to: mm(z.h), b: mm(a.b), tf: mm(a.tf), tw: mm(a.tw) });
export const taperedName = (name: string): string => `${name}, ${t('ai.gen.tapered')}`;
