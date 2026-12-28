import { tPublic } from '../../../../lib/i18n/store.svelte';
import './strings';

type Values = Record<string, string | number>;

export function fill(text: string, values?: Values): string {
  return values ? text.replace(/\{(\w+)\}/g, (whole, name) => (values[name] === undefined ? whole : String(values[name]))) : text;
}

export const tk = (key: string, values?: Values) => fill(tPublic(key), values);
const group = (name: string) => (key: string, values?: Values) => tk(`studio.${name}.${key}`, values);
export const ts = group('truss'), tb = group('beam'), ta = group('arch'), tc = group('concrete');
export const tn = group('span'), tl = group('column'), tf = group('portal'), ti = group('influence'), tv = group('vibration');
