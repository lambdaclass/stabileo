import { modelIndexOfUser, twoD, userFlags, userRot, userVec } from './display';
import { axisTokensIn, planeLettersIn, relabelAxesWith, relabelComponentsWith, supportTypeIn, userLetterIn, type AxisName } from './frame';
import { axesStore } from './axes.svelte';
import { TWO_D_DISPLACEMENT_LABELS, TWO_D_REACTION_LABELS } from '../geometry/coordinate-system';

const MODEL_LETTERS = ['X', 'Y', 'Z'] as const;

const userLetterOf = (modelLetter: string): AxisName => userLetterIn(axesStore.frame, modelLetter);

export const relabelAxes = (text: string): string => relabelAxesWith(axesStore.frame, text);

export const relabelComponents = (text: string): string => relabelComponentsWith(axesStore.frame, text);

export function planeName(plane: string): string {
  return relabelAxes(plane.toUpperCase());
}

export function shownDof(code: string): string {
  const m = /^(u|r|d|θ|R|F|M|k|kr)([xyz])$/.exec(code);
  if (!m) return code;
  return `${m[1]}${userLetterOf(m[2]).toLowerCase()}`;
}

export function shownDofSymbol(code: string): string {
  const s = shownDof(code);
  return s.startsWith('r') && s.length === 2 ? `θ${s[1]}` : s;
}

export function modelDofIndex(userIndex: number): number {
  return userIndex < 3 ? modelIndexOfUser(userIndex) : 3 + modelIndexOfUser(userIndex - 3);
}

export function userVecParts(prefix: string, v: readonly [number, number, number], moment = false): Array<{ name: string; value: number }> {
  const u = moment ? userRot(v[0], v[1], v[2]) : userVec(v[0], v[1], v[2]);
  return u.map((value, i) => ({ name: `${prefix}${MODEL_LETTERS[i]!.toLowerCase()}`, value }));
}

export function axisRatios(v: readonly [number, number, number], is3D: boolean): Array<{ name: string; value: number }> {
  if (!is3D) return [{ name: twoD.horizontal, value: v[0] }, { name: twoD.vertical, value: v[2] }];
  return userFlags(v[0], v[1], v[2]).map((value, i) => ({ name: MODEL_LETTERS[i]!, value }));
}

export function ratiosText(v: readonly [number, number, number], is3D: boolean, digits: number, sep: string): string {
  return axisRatios(v, is3D).map((r) => `${r.name}=${(r.value * 100).toFixed(digits)}%`).join(sep);
}

export function ilShown(q: string): { symbol: string; sign: number } {
  switch (q) {
    case 'Rz': case 'Ry': return { symbol: TWO_D_REACTION_LABELS.vertical, sign: twoD.z(1) };
    case 'Rx': return { symbol: TWO_D_REACTION_LABELS.horizontal, sign: twoD.x(1) };
    case 'My': case 'Mz': return { symbol: TWO_D_REACTION_LABELS.moment, sign: twoD.rot(1) };
    case 'uz': return { symbol: TWO_D_DISPLACEMENT_LABELS.vertical, sign: twoD.z(1) };
    case 'ux': return { symbol: TWO_D_DISPLACEMENT_LABELS.horizontal, sign: twoD.x(1) };
    case 'ry': return { symbol: 'θ', sign: twoD.rot(1) };
    default: return { symbol: q, sign: 1 };
  }
}

/** The sign sentence of these says up or counterclockwise: with the user's axis reversed it reads backwards. */
export const ilSignReversed = (q: string): boolean => ilShown(q).sign === -1;

/** A text that states which way a positive value goes, told when the user's axis runs the other way. */
export const senseText = (tr: (key: string) => string, text: string, sign: number): string => (sign < 0 ? `${text} ${tr('axes.ilSignReversed')}` : text);

export function ilText(q: string, text: string): string {
  const shown = ilShown(q);
  const symbol = q === 'ry' ? q : shown.symbol;
  return text.split(new RegExp(`(?<!\\p{Script=Latin})${q}(?!\\p{Script=Latin})`, 'u')).map((part) => axisTokensIn(axesStore.frame, part)).join(symbol);
}

export const supportTypeShown = (type: string, is3D: boolean): string => supportTypeIn(axesStore.frame, type, is3D);

/** A 2D text whose X is the horizontal and whose Y or Z is the vertical, in the user's names. */
export const planeLettersShown = (text: string): string => planeLettersIn(axesStore.frame, text);

export const axisTextShown = (text: string, is3D: boolean): string => (is3D ? relabelAxes(text) : planeLettersShown(text));

/** The text written for the model axis the user's `userLetter` stands for, renamed: "Force in Z (vertical)" is the user Y's under Y up. */
export function userAxisText(tr: (key: string) => string, key: (modelLetter: 'X' | 'Y' | 'Z') => string, userLetter: 'X' | 'Y' | 'Z'): string {
  return relabelAxes(tr(key(MODEL_LETTERS[modelIndexOfUser(MODEL_LETTERS.indexOf(userLetter))]!)));
}

/** A support type's label, its letters in the user's names: a 2D roller's Y is the vertical. */
export const supportNameShown = (type: string, label: string, is3D: boolean): string => (!is3D && /^(roller|guided)[XYZ]$/.test(type) ? planeLettersShown(label) : relabelAxes(label));
