import { expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { resolve } from 'path';

const dir = resolve(__dirname, '../../../../../docs/releases');

it.fails('known wrong result: #2595 every release page links every translation of the same release', () => {
  const byVersion = new Map<string, string[]>();
  for (const f of readdirSync(dir)) {
    const m = /^(v\d+\.\d+\.\d+)(?:\.[a-z]{2})?\.md$/.exec(f);
    if (m) byVersion.set(m[1], [...(byVersion.get(m[1]) ?? []), f]);
  }
  const missing: string[] = [];
  for (const files of byVersion.values()) {
    if (files.length < 2) continue;
    for (const f of files) {
      const switcher = readFileSync(resolve(dir, f), 'utf8').split('\n').slice(0, 6).find(l => l.includes(' · ')) ?? '';
      for (const other of files) if (other !== f && !switcher.includes(`(${other})`)) missing.push(`${f} → ${other}`);
    }
  }
  expect(missing).toEqual([]);
});
