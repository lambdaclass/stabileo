import { describe, it, expect, beforeEach } from 'vitest';
import { historyStore, modelStore } from '../index';
import { designData, verifyOptions } from '../design-data';
import { buildProjectFile, loadFile, storedProjectSnapshot } from '../file';
import { compressSnapshot, decompressSnapshot } from '../../utils/url-sharing';
import { withSavedCovers } from '../../model/stored-design-data';
import type { StoredDesignData } from '../../model/design-data';

const OLD = { beam: 0.025, column: 0.025, slab: 0.025, wall: 0.025, footing: 0.025 };
const TABLE = { beam: 0.03, column: 0.03, slab: 0.025, wall: 0.025, footing: 0.055 };

function frame(): void {
  modelStore.clear(); historyStore.clear();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 3), c = modelStore.addNode(5, 0, 3);
  modelStore.addElement(a, b, 'frame'); modelStore.addElement(b, c, 'frame');
}

function savedBefore(designData?: StoredDesignData) {
  const file = buildProjectFile() as unknown as { snapshot: Record<string, unknown> };
  delete file.snapshot.coverDefaults;
  if (designData) file.snapshot.designData = designData; else delete file.snapshot.designData;
  return file;
}

const open = (file: unknown) => loadFile(new File([JSON.stringify(file)], 'project.ded'));

describe('#2670 a project saved before the Table 20.5.1.3.1 defaults keeps the covers it was designed with', () => {
  beforeEach(frame);

  it('a saved project that states no covers reopens at 25 mm in every kind, and keeps them through the next save', async () => {
    const file = savedBefore();
    expect(file.snapshot.designData).toBeUndefined();
    await open(file);
    expect(designData().covers).toEqual(OLD);
    expect(verifyOptions()).toMatchObject({ cover: 0.025, columnCover: 0.025 });
    const again = buildProjectFile();
    expect(again.snapshot.coverDefaults).toBe('table');
    frame();
    await open(again);
    expect(designData().covers).toEqual(OLD);
  });

  it('a saved project that states one cover keeps it and its other data, the rest at 25 mm', async () => {
    await open(savedBefore({ version: 1, rebarFy: 500, covers: { beam: 0.04 } }));
    expect(designData().covers).toEqual({ ...OLD, beam: 0.04 });
    expect(designData().rebarFy).toBe(500);
  });

  it('a project saved before, in a session file, reopens at 25 mm through the tab path', () => {
    const snap = storedProjectSnapshot(savedBefore().snapshot as never, '3d');
    expect(snap.designData?.covers).toEqual(OLD);
    expect(snap.coverDefaults).toBe('table');
    expect(storedProjectSnapshot(snap, '3d')).toEqual(snap);
  });

  it('negative: a new project starts at the table covers, and a save and reopen keeps them as defaults', async () => {
    expect(designData().covers).toEqual(TABLE);
    const file = buildProjectFile();
    expect(file.snapshot.coverDefaults).toBe('table');
    frame();
    await open(file);
    expect(designData().covers).toEqual(TABLE);
    expect(modelStore.designData?.covers).toBeUndefined();
  });

  it('negative: undo does not stamp the old covers on a new project', () => {
    modelStore.restore(modelStore.snapshot());
    expect(designData().covers).toEqual(TABLE);
  });

  it('a share link carries the mark: a new project\'s link opens at the table covers, an old link at 25 mm', () => {
    const fresh = decompressSnapshot(compressSnapshot(modelStore.snapshot()))!;
    expect(fresh.coverDefaults).toBe('table');
    expect(withSavedCovers(fresh).designData?.covers).toBeUndefined();
    const old = modelStore.snapshot();
    delete old.coverDefaults;
    const link = decompressSnapshot(compressSnapshot(old))!;
    expect(link.coverDefaults).toBeUndefined();
    expect(withSavedCovers(link).designData?.covers).toEqual(OLD);
  });
});
