import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

export const ROOT = resolve(process.cwd(), '../testing/code-differential');
export const OUT = process.env.CODE_DIFFERENTIAL_OUT ?? resolve(ROOT, 'out');

export function readJson<T>(...parts: string[]): T {
  return JSON.parse(readFileSync(resolve(ROOT, ...parts), 'utf8')) as T;
}

export function hasFile(...parts: string[]): boolean {
  return existsSync(resolve(ROOT, ...parts));
}

export function writeOut(name: string, data: unknown): void {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(resolve(OUT, name), `${JSON.stringify(data, null, 1)}\n`);
}
