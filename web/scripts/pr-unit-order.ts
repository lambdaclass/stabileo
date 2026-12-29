import { basename, dirname, join, resolve } from 'node:path';

export function prioritizeUnitTests<T extends { moduleId: string }>(files: T[], root: string, changed: string[]): T[] {
  const direct = new Set(changed.map(path => resolve(root, path)));
  const nearby = new Set<string>();
  for (const path of direct) {
    const stem = path.replace(/(?:\.svelte)?\.[cm]?[jt]s$|\.svelte$/, '');
    if (stem === path || stem.endsWith('.test')) continue;
    const name = basename(stem) + '.test.ts';
    nearby.add(join(dirname(stem), name));
    nearby.add(join(dirname(stem), '__tests__', name));
  }
  const priority = ({ moduleId }: T) => direct.has(moduleId) ? 0 : nearby.has(moduleId) ? 1 : 2;
  return files.sort((a, b) => priority(a) - priority(b));
}
