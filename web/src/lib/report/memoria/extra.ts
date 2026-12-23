/**
 * Elements the memoria takes from modules that are not always loaded: each registers how to read
 * its own when it loads, and the memoria asks every one registered. A module behind a switch so
 * enters the memoria without the memoria importing it.
 */
import type { MemoriaElement } from './types';

export type MemoriaElementsOf = (tr: (key: string, params?: Record<string, string | number>) => string, locale: string) => MemoriaElement[];

const providers: MemoriaElementsOf[] = [];

export function provideMemoriaElements(f: MemoriaElementsOf): void {
  if (!providers.includes(f)) providers.push(f);
}

export function extraMemoriaElements(tr: Parameters<MemoriaElementsOf>[0], locale: string): MemoriaElement[] {
  return providers.flatMap((f) => f(tr, locale));
}
