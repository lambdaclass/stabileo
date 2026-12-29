import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import '../../store/index';
import { addLoads } from '../../store/load-ops';
import { sharedValue } from '../shared-value.svelte';
import { loadsSignature } from '../scene-sync';

beforeAll(async () => { await new Promise((r) => setTimeout(r, 0)); });
beforeEach(() => { modelStore.clear(); });

describe('sharedValue', () => {
  it('gives the value as it is now, after each change of what it reads', () => {
    const a = modelStore.addNode(0, 0, 0);
    addLoads([{ type: 'nodal3d', data: { id: 0, nodeId: a, fx: 0, fy: 0, fz: -10, mx: 0, my: 0, mz: 0, caseId: 1 } }]);
    const signature = sharedValue(() => loadsSignature(false));
    const first = signature();
    expect(signature()).toBe(first);
    expect(first).toBe(loadsSignature(false));

    modelStore.updateNode(a, 0, 0, 2);
    const moved = signature();
    expect(moved).not.toBe(first);
    expect(moved).toBe(loadsSignature(false));

    modelStore.addNode(5, 5, 5);
    expect(signature()).toBe(loadsSignature(false));
  });
});

describe('the 3D view\'s loads', () => {
  it('are compared by one signature shared by every effect that redraws them', () => {
    const sync = readFileSync(join(__dirname, '../scene-sync.ts'), 'utf8');
    expect(sync).toContain('const currentLoadsSignature = sharedValue(() => loadsSignature(projectFlag()));');
    expect(sync).toMatch(/const sig = currentLoadsSignature\(\);\n\s*if \(ctx\.lastLoadsSig === sig\) return;/);
  });
});
