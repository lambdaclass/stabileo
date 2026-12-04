import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../features', async (original) => ({ ...(await original<typeof import('../../features')>()), reinforcementSheets: () => false, unifiedPlates: () => false }));

import { historyStore, modelStore } from '../index';
import { designContextOptions, designData, verifyOptions } from '../design-data';
import { buildProjectFile, loadFile, storedProjectSnapshot } from '../file';
import { compressSnapshot, decompressSnapshot } from '../../utils/url-sharing';
import { withSavedCovers } from '../../model/stored-design-data';
import { coversUnderMinimum, defaultDesignData, LEGACY_DEFAULT_COVERS, minimumCover, tableCovers, withCirsocCovers } from '../../model/design-data';

describe('the design data covers in a build without the reinforcement sheets or the unified plates', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('reads the build as one without the table covers', () => {
    expect(tableCovers()).toBe(false);
  });

  it('states nothing: 25 mm for every kind', () => {
    expect(defaultDesignData().covers).toEqual({ beam: 0.025, column: 0.025, slab: 0.025, wall: 0.025, footing: 0.025 });
    expect(defaultDesignData().covers).toEqual(LEGACY_DEFAULT_COVERS);
    expect(designContextOptions().coverFor('beam')).toBe(0.025);
    expect(verifyOptions()).toEqual({ rebarFy: 420, cover: 0.025, columnCover: 0.025, stirrupDia: 8 });
  });

  it('a new footing takes the 25 mm default', () => {
    const id = modelStore.addFooting(modelStore.addNode(0, 0, 0));
    expect(modelStore.model.footings.get(id)!.cover).toBe(0.025);
  });

  it('keeps the fixed minimums by kind, exposure and bar', () => {
    expect(minimumCover('beam', 'interior', 25)).toBe(0.04);
    expect(minimumCover('slab', 'interior', 16)).toBe(0.02);
    expect(minimumCover('slab', 'exterior', 16)).toBe(0.04);
    expect(minimumCover('column', 'exterior', 20)).toBe(0.05);
    expect(minimumCover('footing', 'interior', 16)).toBe(0.075);
  });

  it('says the 25 mm defaults are under the minimum for beams, columns and footings, and the preset sets them all to it', () => {
    const d = defaultDesignData();
    expect(coversUnderMinimum(d).map((x) => x.kind)).toEqual(['beam', 'column', 'footing']);
    const p = withCirsocCovers(d);
    expect(p.covers).toEqual({ beam: 0.04, column: 0.04, slab: 0.02, wall: 0.02, footing: 0.075 });
    expect(coversUnderMinimum(p)).toEqual([]);
  });
});

describe('#2670 a project saved under the table defaults, opened in a build without them', () => {
  const TABLE = { beam: 0.03, column: 0.03, slab: 0.025, wall: 0.025, footing: 0.055 };
  beforeEach(() => {
    modelStore.clear(); historyStore.clear();
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 3);
    modelStore.addElement(a, b, 'frame');
  });
  const savedUnderTable = (covers?: Record<string, number>) => {
    const file = buildProjectFile() as unknown as { snapshot: Record<string, unknown> };
    file.snapshot.coverDefaults = 'table';
    file.snapshot.designData = covers ? { version: 1, rebarFy: 500, covers } : undefined;
    if (!covers) delete file.snapshot.designData;
    return file;
  };

  it('reopens a file that states no covers at the table covers it was designed with, and keeps them through the next save', async () => {
    await loadFile(new File([JSON.stringify(savedUnderTable())], 'p.ded'));
    expect(designData().covers).toEqual(TABLE);
    expect(verifyOptions()).toMatchObject({ cover: 0.03, columnCover: 0.03 });
    const again = buildProjectFile();
    modelStore.clear();
    await loadFile(new File([JSON.stringify(again)], 'p.ded'));
    expect(designData().covers).toEqual(TABLE);
  });

  it('keeps a stated cover and its other data, the rest at the table covers', async () => {
    await loadFile(new File([JSON.stringify(savedUnderTable({ beam: 0.045 }))], 'p.ded'));
    expect(designData().covers).toEqual({ ...TABLE, beam: 0.045 });
    expect(designData().rebarFy).toBe(500);
  });

  it('reopens at the table covers through the tab path and a share link', () => {
    const snap = storedProjectSnapshot(savedUnderTable().snapshot as never, '3d');
    expect(snap.designData?.covers).toEqual(TABLE);
    expect(storedProjectSnapshot(snap, '3d')).toEqual(snap);
    const link = decompressSnapshot(compressSnapshot(savedUnderTable().snapshot as never))!;
    expect(link.coverDefaults).toBe('table');
    expect(withSavedCovers(link).designData?.covers).toEqual(TABLE);
  });

  it('negative: a file saved without the mark keeps the 25 mm it was designed with', async () => {
    const file = savedUnderTable();
    delete file.snapshot.coverDefaults;
    await loadFile(new File([JSON.stringify(file)], 'p.ded'));
    expect(designData().covers).toEqual(LEGACY_DEFAULT_COVERS);
  });
});
