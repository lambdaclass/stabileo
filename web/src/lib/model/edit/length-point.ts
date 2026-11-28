import { axesStore } from '../../axes/axes.svelte';
import { modelVec, userVec } from '../../axes/display';
import { parseDecimal } from '../../utils/numeric-input';
import { fromDisplay, toDisplay, type UnitSystem } from '../../utils/units';
import type { Vec3 } from './affine';

export interface LengthPoint {
  position: Vec3 | null;
  text: string;
  display: string;
}

export const originPoint: LengthPoint = { position: [0, 0, 0], text: '0; 0; 0', display: '' };

function convention(system: UnitSystem): string {
  const { up, right, hand } = axesStore.choice;
  return [system, up, right, hand].join('/');
}

export function readLengthPoint(text: string, system: UnitSystem, allowSpaces = false): LengthPoint {
  const tokens = allowSpaces ? text.trim().split(/[;\s]+/).filter(Boolean) : text.split(';');
  const values = tokens.map(parseDecimal);
  const si = (v: number) => fromDisplay(v, 'length', system);
  const [x, y, z] = values;
  const position = values.length === 3 && x != null && y != null && z != null
    ? modelVec(si(x), si(y), si(z)) : null;
  return { text, display: convention(system), position };
}

export function displayLengthPoint(draft: LengthPoint, system: UnitSystem): string {
  if (!draft.position || draft.display === convention(system)) return draft.text;
  return userVec(...draft.position).map(n => toDisplay(n, 'length', system)).join('; ');
}
