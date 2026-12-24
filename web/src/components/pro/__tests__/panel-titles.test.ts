import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PRO_TAB_TITLE } from '../../../lib/pro/tab-title';

const stages = readFileSync(join(process.cwd(), 'src/lib/pro/stages.ts'), 'utf8');

describe('the PRO panel says where it is', () => {
  it('has a title for every panel a ribbon command opens, never the fallback "Nodes"', () => {
    const titled = new Set(Object.keys(PRO_TAB_TITLE));
    const opened = new Set([...stages.matchAll(/tab: '([a-zA-Z]+)'/g)].map((m) => m[1]!));
    expect([...opened].filter((tab) => !titled.has(tab))).toEqual([]);
  });
});
