/** A study designed from the workspace: the run as it goes, what it would change, applied or left. */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { jointStudies } from '../joint-studies.svelte';
import { jointSizing } from '../joint-sizing.svelte';
import { DEFAULT_PREFERENCES } from '../../joint-study/design/preferences';
import { migrateJointStudies } from '../../joint-study/study';
import type { EndPlateConnection } from '../../joint-study/connections';

const names = { column: 'Column', beam: 'Beam', brace: 'Brace', rafter: 'Rafter', girder: 'Girder', chord: 'Chord', diagonal: 'Diagonal', post: 'Post', purlin: 'Purlin' };

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); jointStudies.clear(); jointSizing.clear(); });

const plateOf = (id: number) => jointStudies.get(id)!.connections.find((c) => c.kind === 'endPlate') as EndPlateConnection;

describe('a joint designed from its workspace', () => {
  it('keeps the criteria with the project and reads them back', () => {
    const id = jointStudies.addScratch('beamColumn', 'J', names, 'C1');
    expect(jointSizing.preferences()).toEqual(DEFAULT_PREFERENCES);
    jointSizing.setPreferences({ ...DEFAULT_PREFERENCES, diameters: [20], target: 0.8 });
    expect(jointSizing.preferences().diameters).toEqual([20]);
    const saved = migrateJointStudies(JSON.parse(JSON.stringify(modelStore.model.jointStudies)));
    expect(saved?.preferences?.target).toBe(0.8);
    jointStudies.update(id, { name: 'renamed' });
    expect(jointSizing.preferences().target).toBe(0.8);
  });

  it('runs, waits to be applied, and when applied writes the sizes into the study and analyses it', async () => {
    const id = jointStudies.addScratch('beamColumn', 'J', names, 'C1');
    jointStudies.update(id, { quality: 'fast', connections: jointStudies.get(id)!.connections.map((c) => (c.kind === 'endPlate' ? { ...c, plateT: 10 } : c)) });
    jointSizing.setPreferences({ ...DEFAULT_PREFERENCES, thicknesses: [10, 12, 16, 20, 25] });
    const before = JSON.stringify(jointStudies.get(id)!.connections);
    const running = jointSizing.size(id);
    expect(jointSizing.of(id)?.status).toBe('running');
    await running;
    const run = jointSizing.of(id)!;
    expect(run.status).toBe('done');
    expect(run.outcome).not.toBeNull();
    expect(run.rounds.length).toBeGreaterThan(0);
    expect(JSON.stringify(jointStudies.get(id)!.connections)).toBe(before);
    await jointSizing.apply(id);
    expect(jointSizing.of(id)).toBeNull();
    expect(JSON.stringify(jointStudies.get(id)!.connections)).toBe(JSON.stringify(run.outcome!.study.connections));
    expect(DEFAULT_PREFERENCES.thicknesses.concat([10])).toContain(plateOf(id).plateT);
    expect(jointStudies.runOf(id)?.status).toBe('done');
  }, 600_000);

  it('is left without touching the study', async () => {
    const id = jointStudies.addScratch('beamColumn', 'J', names, 'C1');
    jointStudies.update(id, { quality: 'fast' });
    const before = JSON.stringify(jointStudies.get(id)!.connections);
    const running = jointSizing.size(id);
    jointSizing.stop(id);
    await running;
    expect(jointSizing.of(id)?.status).toBe('stopped');
    jointSizing.discard(id);
    expect(jointSizing.of(id)).toBeNull();
    expect(JSON.stringify(jointStudies.get(id)!.connections)).toBe(before);
  }, 300_000);
});
