export type AxisName = 'X' | 'Y' | 'Z';
export type Sign = 1 | -1;
export type SignedAxis = `${'+' | '-'}${AxisName}`;
export type Handedness = 'right' | 'left';
export type Vec3 = readonly [number, number, number];

export interface AxesChoice {
  up: SignedAxis;
  right: SignedAxis;
  hand: Handedness;
}

export const AXIS_NAMES: readonly AxisName[] = ['X', 'Y', 'Z'];

/** What may not touch a letter that names an axis: «X方向» and «X'te» name one, the first letters of «Yük» and «Zuć» do not. */
const LETTER = String.raw`\p{Script=Latin}`;
const AXIS = new RegExp(`(?<!${LETTER})[XYZ](?!${LETTER})`, 'gu');
const AXIS_OR_PLANE = new RegExp(`(?<!${LETTER})[XYZ]{1,2}(?!${LETTER})`, 'gu');
const SIGNED_AXIS = new RegExp(`(?:(?<=[XYZ])([+−-])|(?<![${LETTER}\\p{N}])([+−-]?))([XYZ])(?!${LETTER})`, 'gu');
const COMPONENT = new RegExp(`(?<!${LETTER})(F|R|M|u|d|θ|δ|r)([xyz])(?!${LETTER})`, 'gu');

export const DEFAULT_AXES: AxesChoice = { up: '+Z', right: '+X', hand: 'right' };

export interface AxesFrame {
  readonly choice: AxesChoice;
  readonly rows: readonly [Vec3, Vec3, Vec3];
  readonly det: Sign;
  readonly identity: boolean;
}

function parse(s: SignedAxis): { index: number; sign: Sign } {
  return { index: AXIS_NAMES.indexOf(s[1] as AxisName), sign: s[0] === '-' ? -1 : 1 };
}

function unit(k: number, sign: number): [number, number, number] {
  const v: [number, number, number] = [0, 0, 0];
  v[k] = sign;
  return v;
}

function determinant(r: readonly Vec3[]): number {
  return r[0][0] * (r[1][1] * r[2][2] - r[1][2] * r[2][1])
    - r[0][1] * (r[1][0] * r[2][2] - r[1][2] * r[2][0])
    + r[0][2] * (r[1][0] * r[2][1] - r[1][1] * r[2][0]);
}

export function validChoice(c: Partial<AxesChoice> | null | undefined): c is AxesChoice {
  if (!c || typeof c !== 'object') return false;
  const ok = (s: unknown) => typeof s === 'string' && /^[+-][XYZ]$/.test(s);
  const hand = (h: unknown) => h === 'right' || h === 'left';
  return ok(c.up) && ok(c.right) && c.up![1] !== c.right![1] && hand(c.hand);
}

export const sameChoice = (a: AxesChoice, b: AxesChoice): boolean => a.up === b.up && a.right === b.right && a.hand === b.hand;

export function makeFrame(choice: AxesChoice): AxesFrame {
  if (!validChoice(choice)) throw new Error(`Invalid axes choice: ${JSON.stringify(choice)}`);
  const up = parse(choice.up);
  const right = parse(choice.right);
  const third = 3 - up.index - right.index;
  const rows: [number, number, number][] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  rows[up.index] = unit(2, up.sign);
  rows[right.index] = unit(0, right.sign);
  rows[third] = unit(1, 1);
  if (Math.sign(determinant(rows)) !== (choice.hand === 'right' ? 1 : -1)) rows[third] = unit(1, -1);
  const det = Math.sign(determinant(rows)) as Sign;
  const identity = rows.every((r, i) => r.every((v, j) => v === (i === j ? 1 : 0)));
  return { choice, rows: rows as unknown as [Vec3, Vec3, Vec3], det, identity };
}

export function toUser(f: AxesFrame, v: Vec3): [number, number, number] {
  const [r0, r1, r2] = f.rows;
  return [
    r0[0] * v[0] + r0[1] * v[1] + r0[2] * v[2],
    r1[0] * v[0] + r1[1] * v[1] + r1[2] * v[2],
    r2[0] * v[0] + r2[1] * v[1] + r2[2] * v[2],
  ];
}

export function toModel(f: AxesFrame, u: Vec3): [number, number, number] {
  const [r0, r1, r2] = f.rows;
  return [
    r0[0] * u[0] + r1[0] * u[1] + r2[0] * u[2],
    r0[1] * u[0] + r1[1] * u[1] + r2[1] * u[2],
    r0[2] * u[0] + r1[2] * u[1] + r2[2] * u[2],
  ];
}

export function pseudoToUser(f: AxesFrame, v: Vec3): [number, number, number] {
  return toUser(f, v).map((x) => f.det * x) as [number, number, number];
}

export function pseudoToModel(f: AxesFrame, u: Vec3): [number, number, number] {
  return toModel(f, u).map((x) => f.det * x) as [number, number, number];
}

export function userAxisAlong(f: AxesFrame, modelAxis: number): { name: AxisName; sign: Sign } {
  for (let i = 0; i < 3; i++) {
    const c = f.rows[i][modelAxis];
    if (c !== 0) return { name: AXIS_NAMES[i], sign: c as Sign };
  }
  throw new Error(`No user axis along model axis ${modelAxis}`);
}

export function signedLabel(a: { name: AxisName; sign: Sign }): string {
  return `${a.sign < 0 ? '−' : '+'}${a.name}`;
}

export function upLabel(f: AxesFrame): string {
  return signedLabel(userAxisAlong(f, 2));
}

export function gravityLabel(f: AxesFrame): string {
  const up = userAxisAlong(f, 2);
  return signedLabel({ name: up.name, sign: (-up.sign) as Sign });
}

export function horizontalNames(f: AxesFrame): [AxisName, AxisName] {
  return [userAxisAlong(f, 0).name, userAxisAlong(f, 1).name];
}

export function plane2D(f: AxesFrame): { horizontal: { name: AxisName; sign: Sign }; vertical: { name: AxisName; sign: Sign }; normal: { name: AxisName; sign: Sign } } {
  return { horizontal: userAxisAlong(f, 0), vertical: userAxisAlong(f, 2), normal: userAxisAlong(f, 1) };
}

export function allChoices(): AxesChoice[] {
  const out: AxesChoice[] = [];
  for (const up of ['+X', '-X', '+Y', '-Y', '+Z', '-Z'] as SignedAxis[]) {
    for (const right of ['+X', '-X', '+Y', '-Y', '+Z', '-Z'] as SignedAxis[]) {
      if (right[1] === up[1]) continue;
      for (const hand of ['right', 'left'] as Handedness[]) out.push({ up, right, hand });
    }
  }
  return out;
}

export function userLetterIn(f: AxesFrame, modelLetter: string): AxisName {
  return userAxisAlong(f, AXIS_NAMES.indexOf(modelLetter.toUpperCase() as AxisName)).name;
}

export function relabelAxesWith(f: AxesFrame, text: string): string {
  if (!text) return text;
  return text.replace(AXIS_OR_PLANE, (token) => {
    const letters = [...token].map((l) => userLetterIn(f, l));
    return (token.length === 2 ? letters.sort() : letters).join('');
  });
}

export function supportTypeIn(f: AxesFrame, type: string, is3D: boolean): string {
  const m = /^(roller|guided)([XYZ]{1,2})$/.exec(type);
  // 2D's legacy rollerY is the vertical, the model's Z.
  return m ? `${m[1]}${relabelAxesWith(f, !is3D && m[2] === 'Y' ? 'Z' : m[2]!)}` : type;
}

export function planeLettersIn(f: AxesFrame, text: string): string {
  if (!text) return text;
  return text.replace(AXIS, (l) => userAxisAlong(f, l === 'X' ? 0 : 2).name);
}

export function relabelComponentsWith(f: AxesFrame, text: string): string {
  if (!text) return text;
  return text.replace(COMPONENT, (_, p: string, l: string) => `${p}${userLetterIn(f, l).toLowerCase()}`);
}

/** Whether a text names an axis: «Wind +X», «X方向»; not «Yük» or «Zuć». */
export const namesAxis = (text: string): boolean => text.search(AXIS) >= 0;

/** Each axis a text names, letter by letter, without its sign. */
export const axisLettersIn = (f: AxesFrame, text: string): string => text.replace(AXIS, (l) => userLetterIn(f, l));

/** Each axis a text names, with the sign it carries: «−X» reads «+Z» where the user's Z runs against the model's X. */
export function axisTokensIn(f: AxesFrame, text: string): string {
  if (f.identity || !text) return text;
  return text.replace(SIGNED_AXIS, (_, adjacent: string | undefined, first: string | undefined, letter: string) => {
    const sign = adjacent ?? first ?? '';
    const a = userAxisAlong(f, AXIS_NAMES.indexOf(letter as AxisName));
    if (!sign) return a.name;
    const s = (sign === '+' ? 1 : -1) * a.sign;
    return `${s > 0 ? '+' : sign === '-' ? '-' : '−'}${a.name}`;
  });
}

/** An axis as the name of a load carries it: «−X», «X + 0.3 Y», «X 100 % + Y 30 %», «Y = 6 m». */
const LOAD_AXIS = new RegExp(`(?:([+−-])( ?))?(?:(?<![\\p{N}.,])(\\d+[.,]\\d+ ))?(?<![${LETTER}\\p{N}])([XYZ])(?!${LETTER})(?:( = )([−-]?)(\\d+(?:[.,]\\d+)?))?`, 'gu');
/** The two plan components of an oblique direction, «(0.7071, −0.7071)». */
const PLAN_DIRECTION = /\(([−-]?\d+(?:\.\d+)?), ([−-]?\d+(?:\.\d+)?)\)/g;

/** Coordinates along an axis up to their unit, «y = 0 to 6 m», «y = 4, 8 m», or one alone, «z = 0». */
const PLACE = new RegExp(`(?<![${LETTER}\\p{N}])([xyz]) = ((?:[−-]?\\d+(?:[.,]\\d+)?(?:(?! [mм](?!${LETTER}))[^=()])*?)(?= [mм](?!${LETTER}))|[−-]?\\d+(?:[.,]\\d+)?)`, 'gu');
/** The side of a span toward which a crane's trolley stands, «x+». */
const PLACE_SIDE = new RegExp(`(?<![${LETTER}\\p{N}])([xyz])([+−])(?= )`, 'gu');

/** Each coordinate a sentence states beside its axis, on the user's axis and with its sign. */
export function placesIn(f: AxesFrame, text: string): string {
  if (f.identity) return text;
  const along = (letter: string) => userAxisAlong(f, 'xyz'.indexOf(letter));
  return text
    .replace(PLACE, (_, letter: string, values: string) => {
      const a = along(letter);
      const shown = a.sign > 0 ? values : values.replace(/([−-]?)(\d+(?:[.,]\d+)?)/g, (_m, minus: string, n: string) => (minus || /^[0.,]+$/.test(n) ? n : `−${n}`));
      return `${a.name.toLowerCase()} = ${shown}`;
    })
    .replace(PLACE_SIDE, (_, letter: string, side: string) => {
      const a = along(letter);
      return `${a.name.toLowerCase()}${(side === '+') === (a.sign > 0) ? '+' : '−'}`;
    });
}

/** Whether a load's name says a direction or a place of the plan, by its axes or by its components. */
export const namesDirection = (text: string): boolean => namesAxis(text) || text.search(PLAN_DIRECTION) >= 0 || text.search(PLACE) >= 0;

/**
 * The name of a load in the user's axes: the same vector and the same place. The sign goes with the axis across a
 * factor («X + 0.3 Y» is «X − 0.3 Z» where the user's Z runs against the model's Y), a load along an axis that runs
 * against the user's says so («−Z»), and a coordinate changes with its axis. `line`: an axis with no sign is a line
 * and not a sense (the spans beside a grid, a response spectrum).
 */
export function loadNameIn(f: AxesFrame, text: string, line = false): string {
  if (f.identity) return text;
  const minus = (sign: string | undefined) => (sign === '-' ? '-' : '−');
  return placesIn(f, text)
    .replace(PLAN_DIRECTION, (_, x: string, y: string) => {
      const u = toUser(f, [Number(x.replace('−', '-')), Number(y.replace('−', '-')), 0]);
      const vertical = AXIS_NAMES.indexOf(userAxisAlong(f, 2).name);
      return `(${u.filter((_, i) => i !== vertical).map((v) => String(v === 0 ? 0 : v)).join(', ')})`;
    })
    .replace(LOAD_AXIS, (_, sign: string | undefined, gap: string | undefined, factor: string | undefined, letter: string, equals: string | undefined, below: string | undefined, at: string | undefined) => {
      const a = userAxisAlong(f, AXIS_NAMES.indexOf(letter as AxisName));
      if (equals) {
        const negative = (below !== '') !== (a.sign < 0) && Number(at!.replace(',', '.')) !== 0;
        return `${sign ?? ''}${gap ?? ''}${factor ?? ''}${a.name}${equals}${negative ? minus(below) : ''}${at}`;
      }
      const s = (sign === undefined || sign === '+' ? 1 : -1) * a.sign;
      const shown = sign !== undefined ? (s > 0 ? '+' : minus(sign)) : s < 0 && !line ? '−' : '';
      return `${shown}${gap ?? ''}${factor ?? ''}${a.name}`;
    });
}

/** A 2D rotation is positive from +h toward +v, as in the default frame: so moments of the user's coordinates, h·Fv − v·Fh, balance. */
export function planeSigns(f: AxesFrame): { h: AxisName; v: AxisName; n: AxisName; sx: Sign; sz: Sign; sr: Sign } {
  const h = userAxisAlong(f, 0), v = userAxisAlong(f, 2), n = userAxisAlong(f, 1);
  return { h: h.name, v: v.name, n: n.name, sx: h.sign, sz: v.sign, sr: (h.sign * v.sign) as Sign };
}

export function supportTypeToModel(f: AxesFrame, type: string): string {
  const m = /^(roller|guided)([XYZ]{1,2})$/.exec(type);
  return m ? `${m[1]}${[...m[2]!].map((letter) => AXIS_NAMES[f.rows[AXIS_NAMES.indexOf(letter as AxisName)]!.findIndex((c) => c !== 0)]!).sort().join('')}` : type;
}
