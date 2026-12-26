import { tp } from '../../i18n';
import { isPlainObject } from './actions';
import { AiActionError } from './limits';

export const fail = (detail: string): never => { throw new AiActionError(tp('ai.bld.bad', { detail })); };

export function num(v: unknown, name: string, fallback?: number): number {
  if (v === undefined || v === null) {
    if (fallback === undefined) fail(`${name} is required`);
    return fallback!;
  }
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(`${name} must be a number`);
  return v as number;
}
export const int = (v: unknown, name: string, fallback?: number) => Math.round(num(v, name, fallback));
export const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
export function oneOf<T extends string>(v: unknown, options: readonly T[], name: string, fallback: T): T {
  if (v === undefined || v === null) return fallback;
  if (typeof v !== 'string' || !(options as readonly string[]).includes(v)) fail(`${name} must be one of ${options.join(', ')}`);
  return v as T;
}
export const obj = (v: unknown): Record<string, unknown> => (isPlainObject(v) ? v : {});
