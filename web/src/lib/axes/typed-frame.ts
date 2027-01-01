import { userComponent, along, axisName, modelAxisOf, modelFlags, modelRot, modelVec, signedModelName, userFlags, userRot, userVec } from './display';
import { axisLettersIn, axisTokensIn, type AxisName, type Sign } from './frame';
import { axesStore } from './axes.svelte';
import type { ToModelFrame } from '../model/loads/write-load';

export const typedFrame: ToModelFrame = {
  vec: (v) => modelVec(v[0], v[1], v[2]),
  rot: (v) => modelRot(v[0], v[1], v[2]),
};

export const verticalNameIn = (s: string): string => axisLettersIn(axesStore.frame, s);
export const gravityNameIn = (s: string): string => s.replace('−Z', signedModelName(2, -1));
export const gravityFactorIn = (s: string): string => verticalNameIn(s).replace('−1', along(2).sign > 0 ? '−1' : '+1');
export const verticalCoordIn = (s: string): string => s.replace(/\(([^()]+) − z\)/, (_, level: string) => along(2).sign < 0 ? `(${axisName(2).toLowerCase()} − ${level})` : `(${level} − ${axisName(2).toLowerCase()})`);

export function userSlot(i: number, moment = false): { k: 0 | 1 | 2; sign: Sign; value: (v: number) => number } {
  const m = modelAxisOf((['X', 'Y', 'Z'] as const)[i]!);
  return { k: m.index, sign: userComponent(m.index, 1, moment ? 'pseudovector' : 'vector') as Sign, value: (v) => userComponent(m.index, v, moment ? 'pseudovector' : 'vector') };
}

export interface Six { fx: number; fy: number; fz: number; mx: number; my: number; mz: number }

export function userSix<T extends Six>(v: T): Six {
  const [fx, fy, fz] = userVec(v.fx, v.fy, v.fz);
  const [mx, my, mz] = userRot(v.mx, v.my, v.mz);
  return { fx, fy, fz, mx, my, mz };
}

export type Plane = 'XY' | 'XZ' | 'YZ';
const sortedPlane = (a: string, b: string): Plane => [a, b].sort().join('') as Plane;

export const userPlane = (p: Plane): Plane => sortedPlane(axisName(XYZi(p[0]!)), axisName(XYZi(p[1]!)));
export const modelPlane = (p: Plane): Plane => sortedPlane('XYZ'[modelAxisOf(p[0] as AxisName).index]!, 'XYZ'[modelAxisOf(p[1] as AxisName).index]!);
function XYZi(a: string): 0 | 1 | 2 { return 'XYZ'.indexOf(a) as 0 | 1 | 2; }

export function userDofName(i: number): string {
  return `${i < 3 ? 'u' : 'r'}${axisName((i % 3) as 0 | 1 | 2).toLowerCase()}`;
}

export function modelDof(name: string): { index: number; sign: Sign } | null {
  const m = /^([ur])([xyz])$/.exec(name.trim());
  if (!m) return null;
  const s = userSlot('xyz'.indexOf(m[2]!), m[1] === 'r');
  return { index: s.k + (m[1] === 'r' ? 3 : 0), sign: s.sign };
}

export function userDof(name: string, value: number): { dof: string; value: number } {
  const m = /^([ur])([xyz])$/.exec(name);
  if (!m) return { dof: name, value };
  const k = 'xyz'.indexOf(m[2]!) as 0 | 1 | 2;
  const a = along(k);
  return { dof: `${m[1]}${a.name.toLowerCase()}`, value: userComponent(k, value, m[1] === 'r' ? 'pseudovector' : 'vector') };
}

export function modelFlags6<T>(u: readonly T[]): T[] {
  return [...modelFlags(u[0]!, u[1]!, u[2]!), ...modelFlags(u[3]!, u[4]!, u[5]!)];
}

export function userFlags6<T>(m: readonly T[]): T[] {
  return [...userFlags(m[0]!, m[1]!, m[2]!), ...userFlags(m[3]!, m[4]!, m[5]!)];
}

export function signedAxisText(d: string): string {
  const m = /^([+\-−])([XYZ])$/.exec(d);
  return m ? signedModelName(XYZi(m[2]!), m[1] === '+' ? 1 : -1) : d;
}

export function planNamesIn(s: string): string {
  return axisLettersIn(axesStore.frame, s)
    .replace(/(?<=\()[xy]\b|\b[xy](?=\))/g, (m) => axisName(m === 'x' ? 0 : 1).toLowerCase());
}

export const modelAxisText = (k: 0 | 1 | 2): string => signedModelName(k, 1).replace('+', '');

export const signedNamesIn = (s: string): string => axisTokensIn(axesStore.frame, s);

export const axisNamesIn = (s: string): string => axisLettersIn(axesStore.frame, s);

export function modelDofValue(name: string, value: number): number {
  const m = /^([ur])([xyz])$/.exec(name.trim());
  if (!m) throw new Error(`Invalid user DOF: ${name}`);
  return userSlot('xyz'.indexOf(m[2]!), m[1] === 'r').value(value);
}
