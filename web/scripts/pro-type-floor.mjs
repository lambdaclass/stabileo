#!/usr/bin/env node
/** Raises every rem size of PRO's stylesheets under the floor to it. Idempotent; `--check` lists what is under it and fails. */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FLOOR = 0.74;
const SRC = join(dirname(fileURLToPath(import.meta.url)), '../src');
const SIZE = /(font-size:\s*|font:[^;{}]*?\s)(\d*\.?\d+)rem/g;

export const files = () => [
  ...readdirSync(join(SRC, 'components/pro'), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.svelte') && !f.includes('__tests__')).map((f) => join(SRC, 'components/pro', f)),
  join(SRC, 'styles/pro-kit.css'),
];
export const raise = (text) => text.replace(SIZE, (all, head, n) => (Number(n) < FLOOR ? `${head}${FLOOR}rem` : all));
export const under = (text) => [...text.matchAll(SIZE)].filter((m) => Number(m[2]) < FLOOR).map((m) => m[0]);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let found = 0;
  for (const f of files()) {
    const text = readFileSync(f, 'utf8'), low = under(text);
    if (!low.length) continue;
    found += low.length;
    if (check) console.log(`${relative(SRC, f)}: ${low.join(', ')}`);
    else writeFileSync(f, raise(text));
  }
  console.log(check ? `${found} sizes under ${FLOOR}rem` : `${found} sizes raised to ${FLOOR}rem`);
  if (check && found) process.exitCode = 1;
}
